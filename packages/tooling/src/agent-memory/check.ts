// Mechanical integrity and hygiene gate for agent-agnostic project memory (`//#agent-memory:check`).
// Enforces boundaries from docs/decisions/0002-agent-agnostic-project-memory.md §6: docs/ root
// cleanliness, AGENTS.md size budgets, minimal frontmatter on docs/decisions/ and docs/solutions/,
// relative link validity, paths: code-coupling, AAIF Agent Skills spec compliance, and hygiene.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, posix, relative, resolve } from "node:path";

import { getFrontmatterString, isValidIsoDate, parseFrontmatter } from "./frontmatter.ts";
import type { FrontmatterValue } from "./frontmatter.ts";
import { checkLinksAndHygiene, resolveLinkTarget } from "./hygiene.ts";

const ROOT_AGENTS_MAX_LINES = 120;
const ROOT_AGENTS_MAX_BYTES = 6144;
const NESTED_AGENTS_MAX_LINES = 80;
const NESTED_AGENTS_MAX_BYTES = 4096;

const SKILL_NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const SKILL_MAX_NAME_LEN = 64;
const SKILL_MAX_DESC_LEN = 1024;
const SKILL_MAX_LINES = 500;

const ALLOWED_SKILL_KEYS: ReadonlySet<string> = new Set([
  "name",
  "description",
  "license",
  "compatibility",
  "metadata",
  "allowed-tools",
]);

const VALID_STATUSES: ReadonlySet<string> = new Set(["active", "superseded", "deprecated"]);
const ALLOWED_DOCS_ROOT_FILES: ReadonlySet<string> = new Set([
  "docs/README.md",
  "docs/GLOSSARY.md",
]);

export interface MemoryCheckContext {
  readonly root: string;
  readonly repoFiles: readonly string[];
}

function isMemoryDoc(file: string): boolean {
  return (
    file === "AGENTS.md" ||
    file.endsWith("/AGENTS.md") ||
    (file.startsWith("docs/") && file.endsWith(".md")) ||
    (file.startsWith(".agents/skills/") && file.endsWith(".md"))
  );
}

function requiresNoteFrontmatter(file: string): boolean {
  if (file.startsWith("docs/decisions/") && file.endsWith(".md")) {
    return file !== "docs/decisions/0000-template.md";
  }
  return file.startsWith("docs/solutions/") && file.endsWith(".md");
}

function isSkillFile(file: string): boolean {
  return /^\.agents\/skills\/[^/]+\/SKILL\.md$/u.test(file);
}

function checkAgentsBudget(file: string, content: string): string[] {
  const problems: string[] = [];
  const lineCount = content.replaceAll("\r\n", "\n").split("\n").length;
  const byteCount = Buffer.byteLength(content, "utf8");
  const isRoot = file === "AGENTS.md";
  const maxLines = isRoot ? ROOT_AGENTS_MAX_LINES : NESTED_AGENTS_MAX_LINES;
  const maxBytes = isRoot ? ROOT_AGENTS_MAX_BYTES : NESTED_AGENTS_MAX_BYTES;

  if (lineCount > maxLines) {
    problems.push(
      `${file}: exceeds size budget (${String(lineCount)} lines > ${String(maxLines)} max); move detail into docs/`,
    );
  }
  if (byteCount > maxBytes) {
    problems.push(
      `${file}: exceeds byte budget (${String(byteCount)} bytes > ${String(maxBytes)} max); move detail into docs/`,
    );
  }

  return problems;
}

function checkPathsCoupling(
  file: string,
  status: string | undefined,
  pathsEntry: FrontmatterValue | undefined,
  repoFiles: readonly string[],
): string[] {
  if (pathsEntry === undefined || pathsEntry.kind === "null") {
    return [];
  }
  if (pathsEntry.kind !== "list" || pathsEntry.values.length === 0) {
    return [`${file}: frontmatter \`paths\` must be a non-empty list of repo-relative globs`];
  }

  const problems: string[] = [];
  for (const glob of pathsEntry.values) {
    if (glob.trim() === "" || glob.startsWith("/") || glob.startsWith("..")) {
      problems.push(`${file}: invalid \`paths\` entry \`${glob}\`; must be repo-relative`);
      continue;
    }
    if (status === "active" && !repoFiles.some((repoFile) => posix.matchesGlob(repoFile, glob))) {
      problems.push(
        `${file}: active note \`paths\` glob \`${glob}\` matches zero files; update or deprecate this note`,
      );
    }
  }

  return problems;
}

function checkNoteFrontmatter(
  file: string,
  content: string,
  context: MemoryCheckContext,
): string[] {
  const parsed = parseFrontmatter(content);
  if (!parsed.ok) {
    return [`${file}: ${parsed.error}`];
  }
  if (parsed.frontmatter === null) {
    return [
      `${file}: missing YAML frontmatter (requires \`status\` and \`verified_at\` in docs/decisions/ and docs/solutions/)`,
    ];
  }

  const problems: string[] = [];
  const { data } = parsed.frontmatter;
  const status = getFrontmatterString(data, "status");
  const verifiedAt = getFrontmatterString(data, "verified_at");
  const supersededBy = getFrontmatterString(data, "superseded_by");

  if (status === undefined || !VALID_STATUSES.has(status)) {
    problems.push(
      `${file}: frontmatter \`status\` must be one of active | superseded | deprecated`,
    );
  }

  if (verifiedAt === undefined || !isValidIsoDate(verifiedAt)) {
    problems.push(`${file}: frontmatter \`verified_at\` must be a valid YYYY-MM-DD date`);
  }

  if (status === "superseded") {
    if (supersededBy === undefined || supersededBy.trim() === "") {
      problems.push(
        `${file}: \`status: superseded\` requires a relative \`superseded_by\` path to the replacement note`,
      );
    } else {
      const resolved = resolveLinkTarget(context.root, file, supersededBy);
      if (
        resolved === null ||
        relative(context.root, resolved).startsWith("..") ||
        !existsSync(resolved)
      ) {
        problems.push(`${file}: \`superseded_by\` target \`${supersededBy}\` does not exist`);
      }
    }
  }

  problems.push(...checkPathsCoupling(file, status, data["paths"], context.repoFiles));
  return problems;
}

function checkSkillFile(file: string, content: string): string[] {
  const parsed = parseFrontmatter(content);
  if (!parsed.ok) {
    return [`${file}: ${parsed.error}`];
  }
  if (parsed.frontmatter === null) {
    return [`${file}: AAIF skill requires YAML frontmatter with \`name\` and \`description\``];
  }

  const problems: string[] = [];
  const { data } = parsed.frontmatter;
  const folderName = file.split("/")[2] ?? "";

  for (const key of Object.keys(data)) {
    if (!ALLOWED_SKILL_KEYS.has(key)) {
      problems.push(
        `${file}: non-portable frontmatter key \`${key}\`; AAIF skills allow only ${[...ALLOWED_SKILL_KEYS].join(", ")}`,
      );
    }
  }

  const name = getFrontmatterString(data, "name");
  if (name === undefined || !SKILL_NAME_PATTERN.test(name) || name.length > SKILL_MAX_NAME_LEN) {
    problems.push(
      `${file}: \`name\` must be lowercase kebab-case (\`[a-z0-9-]\`) and <= ${String(SKILL_MAX_NAME_LEN)} chars`,
    );
  } else if (name !== folderName) {
    problems.push(`${file}: \`name\` (\`${name}\`) must match directory name (\`${folderName}\`)`);
  }

  const description = getFrontmatterString(data, "description");
  if (
    description === undefined ||
    description.trim().length === 0 ||
    description.length > SKILL_MAX_DESC_LEN
  ) {
    problems.push(
      `${file}: \`description\` must be a non-empty string <= ${String(SKILL_MAX_DESC_LEN)} chars`,
    );
  }

  const lineCount = content.replaceAll("\r\n", "\n").split("\n").length;
  if (lineCount > SKILL_MAX_LINES) {
    problems.push(
      `${file}: exceeds AAIF skill length budget (${String(lineCount)} lines > ${String(SKILL_MAX_LINES)} max)`,
    );
  }

  return problems;
}

function isDisallowedDocsRootFile(file: string): boolean {
  return /^docs\/[^/]+\.md$/u.test(file) && !ALLOWED_DOCS_ROOT_FILES.has(file);
}

/** Validates a single memory/doc/skill file against all applicable boundaries. */
export function checkMemoryFile(
  file: string,
  content: string,
  context: MemoryCheckContext,
): string[] {
  const problems: string[] = [];

  if (isDisallowedDocsRootFile(file)) {
    problems.push(
      `${file}: stray file in docs/ root (only README.md and GLOSSARY.md are allowed); move into docs/decisions/, docs/solutions/<category>/, or the owning package AGENTS.md/README.md`,
    );
  }
  if (file === "AGENTS.md" || file.endsWith("/AGENTS.md")) {
    problems.push(...checkAgentsBudget(file, content));
  }
  if (requiresNoteFrontmatter(file)) {
    problems.push(...checkNoteFrontmatter(file, content, context));
  }
  if (isSkillFile(file)) {
    problems.push(...checkSkillFile(file, content));
  }
  if (isMemoryDoc(file)) {
    problems.push(...checkLinksAndHygiene(context.root, file, content));
  }

  return problems;
}

/** Runs all project-memory checks across the Git repository at `root`. */
export function checkRepoMemory(root: string): string[] {
  const repoFiles = execFileSync(
    "git",
    ["ls-files", "--cached", "--others", "--exclude-standard"],
    {
      cwd: root,
      encoding: "utf8",
    },
  )
    .split("\n")
    .filter((file) => file.length > 0 && existsSync(join(root, file)));

  const context: MemoryCheckContext = { root, repoFiles };
  const problems: string[] = [];

  for (const file of repoFiles) {
    if (!isMemoryDoc(file)) {
      continue;
    }
    const content = readFileSync(join(root, file), "utf8");
    problems.push(...checkMemoryFile(file, content, context));
  }

  return problems;
}

function main(): void {
  const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
  const problems = checkRepoMemory(root);
  if (problems.length > 0) {
    process.stderr.write(`${problems.join("\n")}\n`);
    process.exitCode = 1;
  }
}

const entry = process.argv[1];
if (entry !== undefined && resolve(entry) === import.meta.filename) {
  main();
}
