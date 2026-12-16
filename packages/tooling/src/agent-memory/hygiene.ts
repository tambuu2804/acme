// Relative link, wikilink, hidden-Unicode, local-path, and secret hygiene checks for memory docs.
import { existsSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

import { stripMarkdownCode } from "./frontmatter.ts";

const MARKDOWN_LINK = /!?\[[^\]]*\]\((?<target>[^)\n]+)\)/gu;
const WIKILINK = /\[\[[^\]\n]+\]\]/gu;
const LOCAL_PATH = /(?:\/Users\/|\/home\/|[A-Za-z]:\\)/u;

const SECRET_PATTERNS: readonly { readonly label: string; readonly pattern: RegExp }[] = [
  { label: "GitHub token", pattern: /\b(?:ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/u },
  {
    label: "API key",
    pattern: /\b(?:sk-ant-[A-Za-z0-9_-]{20,}|sk-proj-[A-Za-z0-9_-]{20,})\b/u,
  },
  { label: "AWS access key", pattern: /\bAKIA[0-9A-Z]{16}\b/u },
  { label: "Slack token", pattern: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/u },
  { label: "private key block", pattern: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/u },
];

function isSuspiciousCodePoint(codePoint: number): boolean {
  return (
    (codePoint >= 0x200b && codePoint <= 0x200f) ||
    (codePoint >= 0x202a && codePoint <= 0x202e) ||
    (codePoint >= 0x2066 && codePoint <= 0x2069) ||
    (codePoint >= 0xe0000 && codePoint <= 0xe007f)
  );
}

function checkHiddenUnicode(file: string, content: string): string[] {
  const problems: string[] = [];
  const lines = content.replaceAll("\r\n", "\n").split("\n");

  for (const [lineIndex, line] of lines.entries()) {
    for (const ch of line) {
      const cp = ch.codePointAt(0);
      if (cp === undefined) {
        continue;
      }
      if (isSuspiciousCodePoint(cp) || (cp === 0xfeff && lineIndex > 0)) {
        const hex = cp.toString(16).toUpperCase().padStart(4, "0");
        problems.push(
          `${file}:${String(lineIndex + 1)}: forbidden hidden/bidi Unicode character U+${hex}`,
        );
        break;
      }
    }
  }

  return problems;
}

/**
 * Resolves a Markdown link target to an absolute filesystem path, or `null` for external/anchor
 * links.
 */
export function resolveLinkTarget(root: string, file: string, rawTarget: string): string | null {
  const trimmed = rawTarget.trim();
  const unwrapped =
    trimmed.startsWith("<") && trimmed.endsWith(">") ? trimmed.slice(1, -1).trim() : trimmed;
  const withoutTitle = unwrapped.split(/\s+/u)[0] ?? "";
  if (
    withoutTitle === "" ||
    withoutTitle.startsWith("#") ||
    withoutTitle.startsWith("http://") ||
    withoutTitle.startsWith("https://") ||
    withoutTitle.startsWith("mailto:")
  ) {
    return null;
  }

  const pathPart = withoutTitle.split("#")[0]?.split("?")[0] ?? "";
  if (pathPart === "") {
    return null;
  }

  const decoded = decodeURIComponent(pathPart);
  return resolve(dirname(join(root, file)), decoded);
}

/** Checks relative link integrity, Obsidian wikilinks, local paths, hidden Unicode, and secrets. */
export function checkLinksAndHygiene(root: string, file: string, content: string): string[] {
  const problems = checkHiddenUnicode(file, content);

  for (const { label, pattern } of SECRET_PATTERNS) {
    if (pattern.test(content)) {
      problems.push(`${file}: looks like it contains a ${label}; remove secrets before committing`);
    }
  }

  const stripped = stripMarkdownCode(content);
  const lines = stripped.split("\n");

  for (const [lineIndex, line] of lines.entries()) {
    const where = `${file}:${String(lineIndex + 1)}`;

    if (LOCAL_PATH.test(line)) {
      problems.push(`${where}: machine-local path found; use repo-relative paths instead`);
    }

    if (WIKILINK.test(line)) {
      WIKILINK.lastIndex = 0;
      problems.push(
        `${where}: Obsidian-only \`[[wikilink]]\` found; use standard relative Markdown links`,
      );
    }

    for (const match of line.matchAll(MARKDOWN_LINK)) {
      const target = match.groups?.["target"] ?? "";
      const resolved = resolveLinkTarget(root, file, target);
      if (resolved === null) {
        continue;
      }
      const relToRoot = relative(root, resolved);
      if (relToRoot.startsWith("..") || !existsSync(resolved)) {
        problems.push(`${where}: broken relative link target \`${target}\``);
      }
    }
  }

  return problems;
}
