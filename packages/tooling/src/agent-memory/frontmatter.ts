export type FrontmatterValue =
  | { readonly kind: "string"; readonly value: string }
  | { readonly kind: "list"; readonly values: readonly string[] }
  | { readonly kind: "null" };

interface ParsedFrontmatter {
  readonly data: Readonly<Record<string, FrontmatterValue>>;
  readonly endLine: number;
}

export type FrontmatterParseResult =
  | { readonly ok: true; readonly frontmatter: ParsedFrontmatter | null }
  | { readonly ok: false; readonly error: string };

function stripInlineComment(raw: string): string {
  let inSingle = false;
  let inDouble = false;

  for (let index = 0; index < raw.length; index += 1) {
    const ch = raw[index];
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
    } else if (ch === '"' && !inSingle && raw[index - 1] !== "\\") {
      inDouble = !inDouble;
    } else if (ch === "#" && !inSingle && !inDouble) {
      const prev = raw[index - 1];
      if (index === 0 || prev === " " || prev === "\t") {
        return raw.slice(0, index).trim();
      }
    }
  }

  return raw.trim();
}

function unquote(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed.slice(1, -1).replaceAll('\\"', '"').replaceAll("\\\\", "\\");
  }
  if (trimmed.length >= 2 && trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1).replaceAll("''", "'");
  }
  return trimmed;
}

function parseScalar(raw: string): FrontmatterValue {
  const cleaned = stripInlineComment(raw);
  if (cleaned === "" || cleaned === "null" || cleaned === "~") {
    return { kind: "null" };
  }
  if (cleaned.startsWith("[") && cleaned.endsWith("]")) {
    const inner = cleaned.slice(1, -1).trim();
    if (inner === "") {
      return { kind: "list", values: [] };
    }
    return { kind: "list", values: inner.split(",").map((item) => unquote(item)) };
  }
  return { kind: "string", value: unquote(cleaned) };
}

function findFrontmatterEndIndex(lines: readonly string[]): number {
  for (let index = 1; index < lines.length; index += 1) {
    if (lines[index]?.trim() === "---") {
      return index;
    }
  }
  return -1;
}

function parseBlockScalar(
  headerLines: readonly string[],
  startIndex: number,
  folded: boolean,
): { readonly value: FrontmatterValue; readonly nextIndex: number } {
  const blockLines: string[] = [];
  let index = startIndex;

  while (index < headerLines.length) {
    const nextLine = headerLines[index] ?? "";
    if (nextLine.trim() === "") {
      blockLines.push("");
      index += 1;
      continue;
    }
    if (!nextLine.startsWith(" ") && !nextLine.startsWith("\t")) {
      break;
    }
    blockLines.push(nextLine.trim());
    index += 1;
  }

  return {
    value: {
      kind: "string",
      value: folded ? blockLines.join(" ").trim() : blockLines.join("\n").trim(),
    },
    nextIndex: index,
  };
}

function parseBlockSequence(
  headerLines: readonly string[],
  startIndex: number,
): { readonly value: FrontmatterValue; readonly nextIndex: number } {
  const items: string[] = [];
  let index = startIndex;
  let sawList = false;

  while (index < headerLines.length) {
    const nextLine = headerLines[index] ?? "";
    const nextTrimmed = nextLine.trim();
    if (nextTrimmed === "" || nextTrimmed.startsWith("#")) {
      index += 1;
      continue;
    }
    if (!nextLine.startsWith(" ") && !nextLine.startsWith("\t") && !nextTrimmed.startsWith("- ")) {
      break;
    }
    if (nextTrimmed.startsWith("- ")) {
      sawList = true;
      const item = stripInlineComment(nextTrimmed.slice(2));
      items.push(unquote(item));
    }
    index += 1;
  }

  return {
    value: sawList ? { kind: "list", values: items } : { kind: "null" },
    nextIndex: index,
  };
}

function isBlockScalarMarker(rest: string): boolean {
  return rest === ">" || rest === ">-" || rest === "|" || rest === "|-";
}

export function parseFrontmatter(content: string): FrontmatterParseResult {
  const normalized = content.replaceAll("\r\n", "\n");
  const lines = normalized.split("\n");
  if (lines[0]?.trim() !== "---") {
    return { ok: true, frontmatter: null };
  }

  const endIndex = findFrontmatterEndIndex(lines);
  if (endIndex === -1) {
    return { ok: false, error: "unclosed YAML frontmatter block (missing closing `---`)" };
  }

  const data: Record<string, FrontmatterValue> = {};
  const headerLines = lines.slice(1, endIndex);
  let index = 0;

  while (index < headerLines.length) {
    const rawLine = headerLines[index] ?? "";
    const trimmed = rawLine.trim();
    if (trimmed === "" || trimmed.startsWith("#")) {
      index += 1;
      continue;
    }

    const match = /^(?<key>[A-Za-z0-9_-]+)\s*:(?<rest>.*)$/u.exec(rawLine);
    if (match === null) {
      return {
        ok: false,
        error: `malformed YAML frontmatter at line ${String(index + 2)}: \`${trimmed}\``,
      };
    }

    const key = match.groups?.["key"] ?? "";
    const rest = (match.groups?.["rest"] ?? "").trim();

    if (isBlockScalarMarker(rest)) {
      const parsed = parseBlockScalar(headerLines, index + 1, rest.startsWith(">"));
      data[key] = parsed.value;
      index = parsed.nextIndex;
      continue;
    }

    if (rest === "" || rest.startsWith("#")) {
      const parsed = parseBlockSequence(headerLines, index + 1);
      data[key] = parsed.value;
      index = parsed.nextIndex;
      continue;
    }

    data[key] = parseScalar(rest);
    index += 1;
  }

  return {
    ok: true,
    frontmatter: {
      data,
      endLine: endIndex + 1,
    },
  };
}

export function getFrontmatterString(
  data: Readonly<Record<string, FrontmatterValue>>,
  key: string,
): string | undefined {
  const entry = data[key];
  return entry?.kind === "string" ? entry.value : undefined;
}

export function isValidIsoDate(value: string): boolean {
  const match = /^(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})$/u.exec(value);
  if (match === null) {
    return false;
  }
  const year = Math.trunc(Number(match.groups?.["year"] ?? ""));
  const month = Math.trunc(Number(match.groups?.["month"] ?? ""));
  const day = Math.trunc(Number(match.groups?.["day"] ?? ""));
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

export function stripMarkdownCode(content: string): string {
  const lines = content.replaceAll("\r\n", "\n").split("\n");
  const output: string[] = [];
  let fenceChar: "`" | "~" | null = null;
  let fenceLength = 0;

  for (const line of lines) {
    const trimmed = line.trimStart();
    if (fenceChar === null) {
      const openMatch = /^(?<fence>`{3,}|~{3,})/u.exec(trimmed);
      if (openMatch !== null) {
        const fence = openMatch.groups?.["fence"] ?? "```";
        fenceChar = fence.startsWith("~") ? "~" : "`";
        fenceLength = fence.length;
        output.push("");
        continue;
      }
      output.push(stripInlineCode(line));
    } else {
      const closePattern = fenceChar === "`" ? /^`{3,}\s*$/u : /^~{3,}\s*$/u;
      if (closePattern.test(trimmed) && trimmed.trim().length >= fenceLength) {
        fenceChar = null;
        fenceLength = 0;
      }
      output.push("");
    }
  }

  return output.join("\n");
}

function stripInlineCode(line: string): string {
  let result = "";
  let index = 0;

  while (index < line.length) {
    if (line[index] === "`") {
      let tickCount = 0;
      while (line[index + tickCount] === "`") {
        tickCount += 1;
      }
      const closer = "`".repeat(tickCount);
      const endIndex = line.indexOf(closer, index + tickCount);
      if (endIndex === -1) {
        result += line.slice(index, index + tickCount);
        index += tickCount;
      } else {
        const spanLength = endIndex + tickCount - index;
        result += " ".repeat(spanLength);
        index = endIndex + tickCount;
      }
    } else {
      result += line[index] ?? "";
      index += 1;
    }
  }

  return result;
}
