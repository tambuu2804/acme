// Deterministic Git & memory-staleness signal harvester (`pnpm agent-memory:harvest`).
// Pre-digests recent commits into a compact, bounded shortlist (stale notes, reverts, bugfix
// hotspots, and cross-directory co-change pairs) so `memory-garden` bots spend tokens on judgment
// rather than paging through raw `git log`.
import { execFileSync } from "node:child_process";
import { dirname, resolve } from "node:path";

import { auditStaleMemory } from "./stale.ts";
import type { StaleEntry } from "./stale.ts";

const DEFAULT_DAYS = 14;
const DEFAULT_STALE_DAYS = 90;
const DEFAULT_LIMIT = 15;
const DEFAULT_MAX_FILES_PER_COMMIT = 15;

const RECORD_SEP = String.fromCodePoint(0x1e);
const FIELD_SEP = String.fromCodePoint(0x1f);

const REVERT_SUBJECT = /^revert\b|\breverted\b/iu;
const BUGFIX_SUBJECT = /^fix(?:\([^)]+\))?!?:|\b(?:bugfix|hotfix|regression)\b/iu;
const NOISE_FILES: ReadonlySet<string> = new Set(["pnpm-lock.yaml"]);

export interface CommitRecord {
  readonly hash: string;
  readonly date: string;
  readonly subject: string;
  readonly files: readonly string[];
}

export interface BugfixHotspot {
  readonly file: string;
  readonly count: number;
  readonly commits: readonly string[];
}

export interface CoChangePair {
  readonly files: readonly [string, string];
  readonly count: number;
}

export interface HarvestReport {
  readonly days: number;
  readonly totalCommits: number;
  readonly staleNotes: readonly StaleEntry[];
  readonly reverts: readonly CommitRecord[];
  readonly bugfixHotspots: readonly BugfixHotspot[];
  readonly coChangePairs: readonly CoChangePair[];
}

export interface AnalyzeOptions {
  readonly limit: number;
  readonly maxFilesPerCommit: number;
}

export interface HarvestOptions {
  readonly days: number;
  readonly staleDays: number;
  readonly limit: number;
  readonly now: Date;
}

/** Parses `git log --name-only --pretty=format:%x1e%h%x1f%cs%x1f%s` output into commit records. */
export function parseGitLog(raw: string): CommitRecord[] {
  const commits: CommitRecord[] = [];
  const chunks = raw.split(RECORD_SEP);

  for (const chunk of chunks) {
    const trimmed = chunk.trim();
    if (trimmed === "") {
      continue;
    }
    const lines = trimmed.split("\n");
    const header = lines[0] ?? "";
    const [hash = "", date = "", subject = ""] = header.split(FIELD_SEP);
    if (hash === "") {
      continue;
    }
    const files = [
      ...new Set(
        lines
          .slice(1)
          .map((line) => line.trim())
          .filter((line) => line.length > 0),
      ),
    ];
    commits.push({ hash, date, subject, files });
  }

  return commits;
}

/** Returns true if a commit subject looks like a revert. */
export function isRevertCommit(subject: string): boolean {
  return REVERT_SUBJECT.test(subject);
}

/** Returns true if a commit subject looks like a bugfix/hotfix (excluding reverts). */
export function isBugfixCommit(subject: string): boolean {
  return !isRevertCommit(subject) && BUGFIX_SUBJECT.test(subject);
}

function isSignalFile(file: string): boolean {
  return !NOISE_FILES.has(file) && !file.endsWith("/.gitkeep") && file !== ".gitkeep";
}

function collectBugfixHotspots(
  commits: readonly CommitRecord[],
  limit: number,
): readonly BugfixHotspot[] {
  const byFile = new Map<string, string[]>();

  for (const commit of commits) {
    if (!isBugfixCommit(commit.subject)) {
      continue;
    }
    for (const file of commit.files) {
      if (!isSignalFile(file)) {
        continue;
      }
      const list = byFile.get(file) ?? [];
      list.push(commit.hash);
      byFile.set(file, list);
    }
  }

  return [...byFile.entries()]
    .filter(([, hashes]) => hashes.length >= 2)
    .map(([file, commitsList]) => ({ file, count: commitsList.length, commits: commitsList }))
    .toSorted((a, b) => b.count - a.count || a.file.localeCompare(b.file))
    .slice(0, limit);
}

function collectCoChangePairs(
  commits: readonly CommitRecord[],
  options: AnalyzeOptions,
): readonly CoChangePair[] {
  const counts = new Map<string, { readonly pair: readonly [string, string]; count: number }>();

  for (const commit of commits) {
    const files = commit.files.filter((file) => isSignalFile(file)).toSorted();
    if (files.length < 2 || files.length > options.maxFilesPerCommit) {
      continue;
    }
    for (let i = 0; i < files.length; i += 1) {
      const left = files[i];
      if (left === undefined) {
        continue;
      }
      for (let j = i + 1; j < files.length; j += 1) {
        const right = files[j];
        if (right === undefined || dirname(left) === dirname(right)) {
          continue;
        }
        if (left.startsWith("docs/") && right.startsWith("docs/")) {
          continue;
        }
        const key = `${left}\0${right}`;
        const existing = counts.get(key);
        if (existing === undefined) {
          counts.set(key, { pair: [left, right], count: 1 });
        } else {
          existing.count += 1;
        }
      }
    }
  }

  return [...counts.values()]
    .filter((entry) => entry.count >= 2)
    .map((entry) => ({ files: entry.pair, count: entry.count }))
    .toSorted(
      (a, b) =>
        b.count - a.count ||
        a.files[0].localeCompare(b.files[0]) ||
        a.files[1].localeCompare(b.files[1]),
    )
    .slice(0, options.limit);
}

/** Extracts reverts, bugfix hotspots, and cross-directory co-change pairs from commit records. */
export function analyzeCommits(
  commits: readonly CommitRecord[],
  options: AnalyzeOptions,
): {
  readonly reverts: readonly CommitRecord[];
  readonly bugfixHotspots: readonly BugfixHotspot[];
  readonly coChangePairs: readonly CoChangePair[];
} {
  const reverts = commits
    .filter((commit) => isRevertCommit(commit.subject))
    .slice(0, options.limit);
  const bugfixHotspots = collectBugfixHotspots(commits, options.limit);
  const coChangePairs = collectCoChangePairs(commits, options);
  return { reverts, bugfixHotspots, coChangePairs };
}

/** Runs the full deterministic harvest across a Git repository. */
export function harvestMemorySignals(root: string, options: HarvestOptions): HarvestReport {
  const sinceDate = new Date(options.now.getTime() - options.days * 86_400_000);
  const sinceIso = sinceDate.toISOString();

  const rawLog = execFileSync(
    "git",
    ["log", `--after=${sinceIso}`, "--name-only", "--pretty=format:%x1e%h%x1f%cs%x1f%s"],
    { cwd: root, encoding: "utf8" },
  );

  const commits = parseGitLog(rawLog);
  const { reverts, bugfixHotspots, coChangePairs } = analyzeCommits(commits, {
    limit: options.limit,
    maxFilesPerCommit: DEFAULT_MAX_FILES_PER_COMMIT,
  });
  const staleNotes = auditStaleMemory(root, {
    maxAgeDays: options.staleDays,
    now: options.now,
  });

  return {
    days: options.days,
    totalCommits: commits.length,
    staleNotes,
    reverts,
    bugfixHotspots,
    coChangePairs,
  };
}

function formatSection(title: string, items: readonly string[]): string {
  const body = items.length === 0 ? "- none" : items.map((item) => `- ${item}`).join("\n");
  return `## ${title} (${String(items.length)})\n${body}`;
}

/** Renders a compact, bounded text report for human or `memory-garden` consumption. */
export function formatHarvestReport(report: HarvestReport): string {
  const sections = [
    `# Memory Harvest (last ${String(report.days)}d, ${String(report.totalCommits)} commits scanned)`,
    formatSection(
      "Stale memory notes",
      report.staleNotes.map(
        (note) => `${note.file} (verified ${note.verifiedAt}): ${note.reasons.join("; ")}`,
      ),
    ),
    formatSection(
      "Reverts",
      report.reverts.map((rev) => {
        const files = rev.files.slice(0, 5).join(", ");
        return `${rev.hash} (${rev.date}) ${rev.subject}${files === "" ? "" : ` [${files}]`}`;
      }),
    ),
    formatSection(
      "Bugfix hotspots >=2 commits",
      report.bugfixHotspots.map(
        (spot) => `${spot.file}: ${String(spot.count)} fixes (${spot.commits.join(", ")})`,
      ),
    ),
    formatSection(
      "Cross-directory co-change pairs >=2 commits",
      report.coChangePairs.map(
        (pair) => `${pair.files[0]} <-> ${pair.files[1]} (${String(pair.count)} commits)`,
      ),
    ),
  ];

  return `${sections.join("\n\n")}\n`;
}

function parseIntFlag(argv: readonly string[], prefix: string, fallback: number): number {
  for (const arg of argv) {
    if (arg.startsWith(prefix)) {
      const raw = arg.slice(prefix.length);
      if (/^\d+$/u.test(raw)) {
        return Math.trunc(Number(raw));
      }
    }
  }
  return fallback;
}

function main(): void {
  const argv = process.argv.slice(2);
  const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
  const report = harvestMemorySignals(root, {
    days: parseIntFlag(argv, "--days=", DEFAULT_DAYS),
    staleDays: parseIntFlag(argv, "--stale-days=", DEFAULT_STALE_DAYS),
    limit: parseIntFlag(argv, "--limit=", DEFAULT_LIMIT),
    now: new Date(),
  });
  process.stdout.write(formatHarvestReport(report));
}

const entry = process.argv[1];
if (entry !== undefined && resolve(entry) === import.meta.filename) {
  main();
}
