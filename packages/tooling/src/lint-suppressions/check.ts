// Rust `#![forbid]` + `clippy::allow_attributes_without_reason` for Oxlint suppressions.
// Every `oxlint-disable*` / `eslint-disable*` comment must name its rules and give a `-- reason`,
// and the locked rules below can never be disabled, by comment or by any Oxlint config. See docs/decisions/0001-rust-grade-strictness.md §2.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

/** Rules that guard the type system itself; matched by rule name, with or without plugin prefix. */
export const LOCKED_RULES: ReadonlySet<string> = new Set([
  "ban-ts-comment",
  "consistent-type-assertions",
  "no-abusive-eslint-disable",
  "no-explicit-any",
  "no-non-null-assertion",
  "no-unsafe-argument",
  "no-unsafe-assignment",
  "no-unsafe-call",
  "no-unsafe-member-access",
  "no-unsafe-return",
  "no-unsafe-type-assertion",
  "switch-exhaustiveness-check",
]);

const SOURCE_FILE = /\.(?:[cm]?[jt]sx?)$/u;
const OXLINT_CONFIG = /(?:^|\/)\.oxlintrc\.jsonc?$|^packages\/oxlint-config\/[^/]+\.json$/u;
/** `"plugin/rule": "off"`, `0`, `["off", …]` or `[0, …]` in an Oxlint config. */
const RULE_OFF = /"(?<rule>[\w@/-]+)"\s*:\s*\[?\s*(?:"off"|0)(?=\s*[,\]}])/gu;
const DIRECTIVE = /(?:\/\/|\/\*)\s*(?:oxlint|eslint)-disable(?:-next-line|-line)?\b(?<rest>.*)$/u;

/** Checks suppression comments in a single source file. */
export function checkSuppressionComments(file: string, content: string): string[] {
  const problems: string[] = [];
  const lines = content.split("\n");

  for (const [index, line] of lines.entries()) {
    const rest = DIRECTIVE.exec(line)?.groups?.["rest"];
    if (rest === undefined) {
      continue;
    }
    const where = `${file}:${String(index + 1)}`;
    const [rulePart = "", reason = ""] = rest.replace(/\*\/\s*$/u, "").split(" -- ");
    const rules = rulePart
      .split(",")
      .map((rule) => rule.trim())
      .filter((rule) => rule.length > 0);
    if (rules.length === 0) {
      problems.push(`${where}: disable comment must name the rules it disables`);
    }
    if (reason.trim().length < 10) {
      problems.push(`${where}: disable comment needs a reason: \`-- <why, 10+ chars>\``);
    }
    for (const rule of rules) {
      const bareName = rule.split("/").at(-1) ?? rule;
      if (LOCKED_RULES.has(bareName)) {
        problems.push(
          `${where}: \`${rule}\` is locked and can't be disabled; fix the types instead`,
        );
      }
    }
  }

  return problems;
}

/** Checks an Oxlint config file for disabled locked rules. */
export function checkOxlintConfig(file: string, content: string): string[] {
  const problems: string[] = [];

  for (const match of content.matchAll(RULE_OFF)) {
    const rule = match.groups?.["rule"] ?? "";
    const bareName = rule.split("/").at(-1) ?? rule;
    if (LOCKED_RULES.has(bareName)) {
      problems.push(`${file}: \`${rule}\` is locked and can't be turned off in config`);
    }
  }

  return problems;
}

/** Runs suppression checks across tracked and untracked non-ignored files in a Git repo. */
export function checkRepoSuppressions(root: string): string[] {
  const tracked = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], {
    cwd: root,
    encoding: "utf8",
  })
    .split("\n")
    .filter((file) => file.length > 0 && existsSync(join(root, file)));

  const problems: string[] = [];

  for (const file of tracked) {
    if (SOURCE_FILE.test(file)) {
      const content = readFileSync(join(root, file), "utf8");
      problems.push(...checkSuppressionComments(file, content));
    }
    if (OXLINT_CONFIG.test(file)) {
      const content = readFileSync(join(root, file), "utf8");
      problems.push(...checkOxlintConfig(file, content));
    }
  }

  return problems;
}

function main(): void {
  const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
  const problems = checkRepoSuppressions(root);
  if (problems.length > 0) {
    process.stderr.write(`${problems.join("\n")}\n`);
    process.exitCode = 1;
  }
}

const entry = process.argv[1];
if (entry !== undefined && resolve(entry) === import.meta.filename) {
  main();
}
