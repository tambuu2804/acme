import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import {
  analyzeCommits,
  formatHarvestReport,
  harvestMemorySignals,
  isBugfixCommit,
  isRevertCommit,
  parseGitLog,
} from "./harvest.ts";

const RECORD_SEP = String.fromCodePoint(0x1e);
const FIELD_SEP = String.fromCodePoint(0x1f);

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir !== undefined) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("commit classification and parsing", () => {
  it("classifies reverts and scoped/freeform bugfixes accurately", () => {
    expect(isRevertCommit('Revert "feat: add cache"')).toBe(true);
    expect(isBugfixCommit('Revert "fix(ui): broken button"')).toBe(false);
    expect(isBugfixCommit("fix(ui): remove stray quote")).toBe(true);
    expect(isBugfixCommit("fix!: handle empty payload")).toBe(true);
    expect(isBugfixCommit("chore: hotfix timeout regression")).toBe(true);
    expect(isBugfixCommit("feat(web): add landing page")).toBe(false);
  });

  it("parses custom-delimited git log output with unique files", () => {
    const raw = [
      `${RECORD_SEP}abc1234${FIELD_SEP}2026-12-14${FIELD_SEP}fix(ui): repair card`,
      "packages/ui/src/card.tsx",
      "apps/web/app/page.tsx",
      "packages/ui/src/card.tsx",
      "",
      `${RECORD_SEP}def5678${FIELD_SEP}2026-12-15${FIELD_SEP}Revert "feat: test"`,
      "apps/web/app/page.tsx",
    ].join("\n");

    expect(parseGitLog(raw)).toStrictEqual([
      {
        hash: "abc1234",
        date: "2026-12-14",
        subject: "fix(ui): repair card",
        files: ["packages/ui/src/card.tsx", "apps/web/app/page.tsx"],
      },
      {
        hash: "def5678",
        date: "2026-12-15",
        subject: 'Revert "feat: test"',
        files: ["apps/web/app/page.tsx"],
      },
    ]);
  });
});

describe("analyzeCommits", () => {
  it("detects reverts, bugfix hotspots, and cross-directory co-change pairs while ignoring bulk sweeps", () => {
    const bulkFiles = Array.from({ length: 20 }, (_, idx) => `dir${String(idx)}/file.ts`);
    const commits = [
      {
        hash: "c1",
        date: "2026-12-10",
        subject: "fix(ui): align card props",
        files: ["packages/ui/src/card.tsx", "apps/web/app/page.tsx", "pnpm-lock.yaml"],
      },
      {
        hash: "c2",
        date: "2026-12-11",
        subject: "fix: hotfix web card rendering",
        files: ["packages/ui/src/card.tsx", "apps/web/app/page.tsx"],
      },
      {
        hash: "c3",
        date: "2026-12-12",
        subject: 'Revert "feat: experimental cache"',
        files: ["apps/web/app/layout.tsx"],
      },
      {
        hash: "c4",
        date: "2026-12-13",
        subject: "chore: bulk format sweep",
        files: bulkFiles,
      },
    ];

    const result = analyzeCommits(commits, { limit: 10, maxFilesPerCommit: 15 });
    expect(result.reverts).toHaveLength(1);
    expect(result.reverts[0]?.hash).toBe("c3");
    expect(result.bugfixHotspots).toStrictEqual([
      { file: "apps/web/app/page.tsx", count: 2, commits: ["c1", "c2"] },
      { file: "packages/ui/src/card.tsx", count: 2, commits: ["c1", "c2"] },
    ]);
    expect(result.coChangePairs).toStrictEqual([
      { files: ["apps/web/app/page.tsx", "packages/ui/src/card.tsx"], count: 2 },
    ]);
  });
});

describe("harvestMemorySignals", () => {
  it("harvests commits and formats a compact report from a real git repository", () => {
    const root = mkdtempSync(join(tmpdir(), "acme-harvest-test-"));
    tempDirs.push(root);

    execFileSync("git", ["init"], { cwd: root });
    execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: root });
    execFileSync("git", ["config", "user.name", "Test User"], { cwd: root });

    mkdirSync(join(root, "apps/web"), { recursive: true });
    mkdirSync(join(root, "packages/ui"), { recursive: true });

    writeFileSync(join(root, "apps/web/page.tsx"), "export const a = 1;\n", "utf8");
    writeFileSync(join(root, "packages/ui/card.tsx"), "export const b = 1;\n", "utf8");
    execFileSync("git", ["add", "."], { cwd: root });
    execFileSync("git", ["commit", "-m", "fix(ui): first fix"], {
      cwd: root,
      env: {
        ...process.env,
        GIT_AUTHOR_DATE: "2026-12-12T10:00:00Z",
        GIT_COMMITTER_DATE: "2026-12-12T10:00:00Z",
      },
    });

    writeFileSync(join(root, "apps/web/page.tsx"), "export const a = 2;\n", "utf8");
    writeFileSync(join(root, "packages/ui/card.tsx"), "export const b = 2;\n", "utf8");
    execFileSync("git", ["add", "."], { cwd: root });
    execFileSync("git", ["commit", "-m", "fix(web): second fix"], {
      cwd: root,
      env: {
        ...process.env,
        GIT_AUTHOR_DATE: "2026-12-14T10:00:00Z",
        GIT_COMMITTER_DATE: "2026-12-14T10:00:00Z",
      },
    });

    const report = harvestMemorySignals(root, {
      days: 14,
      staleDays: 90,
      limit: 10,
      now: new Date("2026-12-15T00:00:00Z"),
    });

    expect(report.totalCommits).toBe(2);
    expect(report.bugfixHotspots).toHaveLength(2);
    expect(report.coChangePairs).toStrictEqual([
      { files: ["apps/web/page.tsx", "packages/ui/card.tsx"], count: 2 },
    ]);

    const formatted = formatHarvestReport(report);
    expect(formatted).toContain("# Memory Harvest (last 14d, 2 commits scanned)");
    expect(formatted).toContain("apps/web/page.tsx <-> packages/ui/card.tsx (2 commits)");
  });
});
