// Rust `#![forbid]` + `clippy::allow_attributes_without_reason` for Oxlint suppressions.
// Every `oxlint-disable*` / `eslint-disable*` comment must name its rules and give a `-- reason`,
// and the locked rules below can never be disabled, by comment or by any Oxlint config. See docs/rust-grade-strictness.md §2.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/** Rules that guard the type system itself; matched by rule name, with or without plugin prefix. */
const LOCKED = new Set([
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

const SOURCE = /\.(?:[cm]?[jt]sx?)$/u;
const CONFIG = /(?:^|\/)\.oxlintrc\.jsonc?$|^packages\/oxlint-config\/[^/]+\.json$/u;
/** `"plugin/rule": "off"`, `0`, `["off", …]` or `[0, …]` in an Oxlint config. */
const RULE_OFF = /"(?<rule>[\w@/-]+)"\s*:\s*\[?\s*(?:"off"|0)(?=\s*[,\]}])/gu;
const DIRECTIVE = /(?:\/\/|\/\*)\s*(?:oxlint|eslint)-disable(?:-next-line|-line)?\b(?<rest>.*)$/u;

const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
const tracked = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], {
  cwd: root,
  encoding: "utf8",
}).split("\n");
const files = tracked.filter((file) => SOURCE.test(file));
const configs = tracked.filter((file) => CONFIG.test(file));

const problems: string[] = [];

for (const file of files) {
  const lines = readFileSync(join(root, file), "utf8").split("\n");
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
      if (LOCKED.has(rule.split("/").at(-1) ?? rule)) {
        problems.push(
          `${where}: \`${rule}\` is locked and can't be disabled; fix the types instead`,
        );
      }
    }
  }
}

for (const file of configs) {
  const text = readFileSync(join(root, file), "utf8");
  for (const match of text.matchAll(RULE_OFF)) {
    const rule = match.groups?.["rule"] ?? "";
    if (LOCKED.has(rule.split("/").at(-1) ?? rule)) {
      problems.push(`${file}: \`${rule}\` is locked and can't be turned off in config`);
    }
  }
}

if (problems.length > 0) {
  process.stderr.write(`${problems.join("\n")}\n`);
  process.exitCode = 1;
}
