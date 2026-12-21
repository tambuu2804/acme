import { isValidIsoDate } from "./frontmatter.ts";

const ALLOWED_ROOT_MARKDOWN_FILES: ReadonlySet<string> = new Set([
  "README.md",
  "AGENTS.md",
  "docs/README.md",
  "docs/GLOSSARY.md",
]);

const ALLOWED_SOLUTION_CATEGORIES: ReadonlySet<string> = new Set([
  "architecture",
  "build-and-tooling",
  "runtime-and-bugs",
  "testing",
]);

const MARKDOWN_FILE_PATTERN = /\.md$/iu;
const WORKSPACE_MARKDOWN_PATTERN = /^(?:apps|packages)\/[^/]+\/(?:README|AGENTS)\.md$/u;
const DECISION_MARKDOWN_PATTERN = /^docs\/decisions\/\d{4}-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/u;
const SOLUTION_MARKDOWN_PATTERN =
  /^docs\/solutions\/(?<category>[a-z-]+)\/(?<date>\d{4}-\d{2}-\d{2})-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/u;
const SKILL_MARKDOWN_PATTERN = /^\.agents\/skills\/[a-z0-9]+(?:-[a-z0-9]+)*\/SKILL\.md$/u;

export function isMarkdownFile(file: string): boolean {
  return MARKDOWN_FILE_PATTERN.test(file);
}

export function isAllowedMarkdownPath(file: string): boolean {
  if (ALLOWED_ROOT_MARKDOWN_FILES.has(file)) {
    return true;
  }
  if (WORKSPACE_MARKDOWN_PATTERN.test(file)) {
    return true;
  }
  if (DECISION_MARKDOWN_PATTERN.test(file)) {
    return true;
  }
  if (SKILL_MARKDOWN_PATTERN.test(file)) {
    return true;
  }
  const solutionMatch = SOLUTION_MARKDOWN_PATTERN.exec(file);
  if (solutionMatch !== null) {
    const category = solutionMatch.groups?.["category"] ?? "";
    const date = solutionMatch.groups?.["date"] ?? "";
    return ALLOWED_SOLUTION_CATEGORIES.has(category) && isValidIsoDate(date);
  }
  return false;
}
