import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { auditStaleMemory, daysSince } from "./stale.ts";

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir !== undefined) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("daysSince", () => {
  it("computes whole UTC days between verified_at and now", () => {
    expect(daysSince("2026-12-15", new Date("2026-12-15T12:00:00Z"))).toBe(0);
    expect(daysSince("2026-09-01", new Date("2026-12-15T00:00:00Z"))).toBe(105);
  });
});

describe("auditStaleMemory", () => {
  it("flags active notes whose coupled files changed after verified_at or exceeded maxAgeDays", () => {
    const root = mkdtempSync(join(tmpdir(), "acme-stale-test-"));
    tempDirs.push(root);

    execFileSync("git", ["init"], { cwd: root });
    execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: root });
    execFileSync("git", ["config", "user.name", "Test User"], { cwd: root });

    mkdirSync(join(root, "docs/decisions"), { recursive: true });
    mkdirSync(join(root, "src"), { recursive: true });

    writeFileSync(join(root, "src/app.ts"), "export const v = 1;\n", "utf8");
    writeFileSync(
      join(root, "docs/decisions/0001-app.md"),
      [
        "---",
        "status: active",
        "verified_at: 2026-01-01",
        "paths:",
        '  - "src/**"',
        "---",
        "# App decision",
      ].join("\n"),
      "utf8",
    );
    execFileSync("git", ["add", "."], { cwd: root });
    execFileSync("git", ["commit", "-m", "initial"], {
      cwd: root,
      env: {
        ...process.env,
        GIT_AUTHOR_DATE: "2026-06-01T10:00:00Z",
        GIT_COMMITTER_DATE: "2026-06-01T10:00:00Z",
      },
    });

    const entries = auditStaleMemory(root, {
      maxAgeDays: 90,
      now: new Date("2026-12-15T00:00:00Z"),
    });

    expect(entries).toHaveLength(1);
    expect(entries[0]?.file).toBe("docs/decisions/0001-app.md");
    expect(entries[0]?.commitsSinceVerified).toBe(1);
    expect(entries[0]?.ageDays).toBeGreaterThan(90);
  });
});
