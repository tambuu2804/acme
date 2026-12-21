import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, posix, resolve } from "node:path";

import { getFrontmatterString, isValidIsoDate, parseFrontmatter } from "./frontmatter.ts";

const DEFAULT_MAX_AGE_DAYS = 90;
const MS_PER_DAY = 86_400_000;

export interface StaleEntry {
  readonly file: string;
  readonly verifiedAt: string;
  readonly ageDays: number;
  readonly commitsSinceVerified: number;
  readonly reasons: readonly string[];
}

export interface StaleAuditOptions {
  readonly maxAgeDays: number;
  readonly now: Date;
}

function isAuditableNote(file: string): boolean {
  if (file.startsWith("docs/decisions/") && file.endsWith(".md")) {
    return file !== "docs/decisions/0000-template.md";
  }
  return file.startsWith("docs/solutions/") && file.endsWith(".md");
}

function nextUtcDayIsoTimestamp(isoDate: string): string {
  const nextDay = new Date(`${isoDate}T00:00:00Z`);
  nextDay.setUTCDate(nextDay.getUTCDate() + 1);
  return `${nextDay.toISOString().slice(0, 10)}T00:00:00Z`;
}

function countCommitsAfter(root: string, isoDate: string, matchedFiles: readonly string[]): number {
  if (matchedFiles.length === 0) {
    return 0;
  }
  const afterNextDay = nextUtcDayIsoTimestamp(isoDate);

  const output = execFileSync(
    "git",
    ["log", `--after=${afterNextDay}`, "--oneline", "--", ...matchedFiles],
    { cwd: root, encoding: "utf8" },
  ).trim();

  if (output === "") {
    return 0;
  }
  return output.split("\n").length;
}

export function daysSince(isoDate: string, now: Date): number {
  const thenMs = Date.parse(`${isoDate}T00:00:00Z`);
  const nowDayMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.max(0, Math.floor((nowDayMs - thenMs) / MS_PER_DAY));
}

export function auditStaleMemory(root: string, options: StaleAuditOptions): StaleEntry[] {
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

  const stale: StaleEntry[] = [];

  for (const file of repoFiles) {
    if (!isAuditableNote(file)) {
      continue;
    }
    const content = readFileSync(join(root, file), "utf8");
    const parsed = parseFrontmatter(content);
    if (!parsed.ok || parsed.frontmatter === null) {
      continue;
    }

    const { data } = parsed.frontmatter;
    if (getFrontmatterString(data, "status") !== "active") {
      continue;
    }
    const verifiedAt = getFrontmatterString(data, "verified_at");
    if (verifiedAt === undefined || !isValidIsoDate(verifiedAt)) {
      continue;
    }

    const ageDays = daysSince(verifiedAt, options.now);
    const pathsEntry = data["paths"];
    const matchedFiles =
      pathsEntry?.kind === "list"
        ? repoFiles.filter((repoFile) =>
            pathsEntry.values.some((glob) => posix.matchesGlob(repoFile, glob)),
          )
        : [];

    const commitsSinceVerified = countCommitsAfter(root, verifiedAt, matchedFiles);
    const reasons: string[] = [];

    if (ageDays > options.maxAgeDays) {
      reasons.push(`verified ${String(ageDays)}d ago (> ${String(options.maxAgeDays)}d)`);
    }
    if (commitsSinceVerified > 0) {
      reasons.push(
        `${String(commitsSinceVerified)} commit(s) touched coupled paths since ${verifiedAt}`,
      );
    }

    if (reasons.length > 0) {
      stale.push({
        file,
        verifiedAt,
        ageDays,
        commitsSinceVerified,
        reasons,
      });
    }
  }

  return stale;
}

function parseMaxAgeDays(argv: readonly string[]): number {
  for (const arg of argv) {
    if (arg.startsWith("--days=")) {
      const raw = arg.slice("--days=".length);
      if (/^\d+$/u.test(raw)) {
        return Math.trunc(Number(raw));
      }
    }
  }
  return DEFAULT_MAX_AGE_DAYS;
}

function main(): void {
  const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
  const maxAgeDays = parseMaxAgeDays(process.argv.slice(2));
  const entries = auditStaleMemory(root, { maxAgeDays, now: new Date() });

  if (entries.length === 0) {
    process.stdout.write("All active memory notes are up to date.\n");
    return;
  }

  for (const entry of entries) {
    process.stdout.write(`${entry.file} (${entry.verifiedAt}): ${entry.reasons.join("; ")}\n`);
  }
}

const entry = process.argv[1];
if (entry !== undefined && resolve(entry) === import.meta.filename) {
  main();
}
