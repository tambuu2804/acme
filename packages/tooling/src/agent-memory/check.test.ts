import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { checkMemoryFile } from "./check.ts";
import type { MemoryCheckContext } from "./check.ts";
import { isValidIsoDate, parseFrontmatter, stripMarkdownCode } from "./frontmatter.ts";

const tempDirs: string[] = [];

function makeTempRepo(files: readonly string[]): MemoryCheckContext {
  const root = mkdtempSync(join(tmpdir(), "acme-memory-test-"));
  tempDirs.push(root);
  for (const rel of files) {
    const full = join(root, rel);
    mkdirSync(join(full, ".."), { recursive: true });
    writeFileSync(full, "placeholder\n", "utf8");
  }
  return { root, repoFiles: files };
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir !== undefined) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("frontmatter utilities", () => {
  it("parses scalars, block lists, comments, and folded descriptions", () => {
    const md = [
      "---",
      "name: project-memory",
      "description: >-",
      "  First line of description",
      "  second line.",
      "paths: # coupled files",
      '  - "packages/tooling/**"',
      "  - docs/README.md",
      "---",
      "# Body",
    ].join("\n");

    const parsed = parseFrontmatter(md);
    expect(parsed).toStrictEqual({
      ok: true,
      frontmatter: {
        endLine: 9,
        data: {
          name: { kind: "string", value: "project-memory" },
          description: { kind: "string", value: "First line of description second line." },
          paths: { kind: "list", values: ["packages/tooling/**", "docs/README.md"] },
        },
      },
    });
  });

  it("validates calendar dates strictly", () => {
    expect(isValidIsoDate("2026-12-15")).toBe(true);
    expect(isValidIsoDate("2026-02-30")).toBe(false);
    expect(isValidIsoDate("2026-13-01")).toBe(false);
    expect(isValidIsoDate("not-a-date")).toBe(false);
  });

  it("strips fenced and inline code while preserving line numbers", () => {
    const md = [
      "Keep [real](a.md) here",
      "Ignore `[[wikilink]]` and `/Users/test` inline",
      "```md",
      "[[inside-fence]]",
      "```",
      "Line six",
    ].join("\n");
    const stripped = stripMarkdownCode(md).split("\n");
    expect(stripped).toHaveLength(6);
    expect(stripped[0]).toContain("[real](a.md)");
    expect(stripped[1]).not.toContain("[[wikilink]]");
    expect(stripped[1]).not.toContain("/Users/test");
    expect(stripped[3]).toBe("");
    expect(stripped[5]).toBe("Line six");
  });
});

describe("checkMemoryFile", () => {
  it("enforces AGENTS.md line budget", () => {
    const ctx = makeTempRepo(["AGENTS.md"]);
    const bloated = Array.from({ length: 125 }, (_, i) => `Line ${String(i + 1)}`).join("\n");
    const problems = checkMemoryFile("AGENTS.md", bloated, ctx);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("exceeds size budget");
  });

  it("validates decision/solution frontmatter and paths coupling", () => {
    const ctx = makeTempRepo([
      "docs/decisions/0001-choice.md",
      "docs/decisions/0002-new.md",
      "packages/tooling/src/agent-memory/check.ts",
    ]);

    const validNote = [
      "---",
      "status: active",
      "verified_at: 2026-12-15",
      "paths:",
      '  - "packages/tooling/src/**"',
      "---",
      "# Choice",
      "See [0002-new.md](0002-new.md).",
    ].join("\n");
    expect(checkMemoryFile("docs/decisions/0001-choice.md", validNote, ctx)).toStrictEqual([]);

    const brokenPaths = [
      "---",
      "status: active",
      "verified_at: 2026-12-15",
      "paths:",
      '  - "packages/deleted/**"',
      "---",
      "# Stale",
    ].join("\n");
    const problems = checkMemoryFile("docs/decisions/0001-choice.md", brokenPaths, ctx);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("matches zero files");
  });

  it("requires superseded_by when status is superseded", () => {
    const ctx = makeTempRepo(["docs/decisions/0001-old.md"]);
    const note = ["---", "status: superseded", "verified_at: 2026-12-15", "---", "# Old"].join(
      "\n",
    );
    const problems = checkMemoryFile("docs/decisions/0001-old.md", note, ctx);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("superseded_by");
  });

  it("rejects stray loose markdown files in docs/ root while allowing README.md and GLOSSARY.md", () => {
    const ctx = makeTempRepo(["docs/README.md", "docs/GLOSSARY.md", "docs/stray.md"]);
    expect(checkMemoryFile("docs/README.md", "# Docs\n", ctx)).toStrictEqual([]);
    expect(checkMemoryFile("docs/GLOSSARY.md", "# Glossary\n", ctx)).toStrictEqual([]);
    const problems = checkMemoryFile("docs/stray.md", "# Stray\n", ctx);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("stray file in docs/ root");
  });

  it("catches broken relative links, wikilinks, local paths, hidden Unicode, and secrets", () => {
    const ctx = makeTempRepo(["docs/README.md"]);
    const badDoc = [
      "# Guide",
      "Broken [missing](nope.md)",
      "Obsidian [[some-note]]",
      "Leaked /Users/alice/secret",
      "Zero-width\u200Bspace",
      "Token ghp_abcdefghijklmnopqrstuvwxyz123456",
    ].join("\n");

    const problems = checkMemoryFile("docs/README.md", badDoc, ctx);
    expect(problems).toHaveLength(5);
    expect(problems.some((p) => p.includes("broken relative link"))).toBe(true);
    expect(problems.some((p) => p.includes("wikilink"))).toBe(true);
    expect(problems.some((p) => p.includes("machine-local path"))).toBe(true);
    expect(problems.some((p) => p.includes("U+200B"))).toBe(true);
    expect(problems.some((p) => p.includes("GitHub token"))).toBe(true);
  });

  it("ignores wikilinks and local paths inside code spans and fences", () => {
    const ctx = makeTempRepo(["docs/README.md"]);
    const safeDoc = [
      "# Guide",
      "Never write `[[wikilinks]]` or `/Users/name` in docs.",
      "```text",
      "/home/dev/project",
      "```",
    ].join("\n");
    expect(checkMemoryFile("docs/README.md", safeDoc, ctx)).toStrictEqual([]);
  });

  it("validates AAIF SKILL.md spec compliance and rejects vendor-only keys", () => {
    const ctx = makeTempRepo([".agents/skills/project-memory/SKILL.md"]);
    const goodSkill = [
      "---",
      "name: project-memory",
      "description: Record durable ADRs and gotchas.",
      "---",
      "# Project Memory",
    ].join("\n");
    expect(checkMemoryFile(".agents/skills/project-memory/SKILL.md", goodSkill, ctx)).toStrictEqual(
      [],
    );

    const badSkill = [
      "---",
      "name: wrong-name",
      "description: Test",
      "disable-model-invocation: true",
      "---",
      "# Bad",
    ].join("\n");
    const problems = checkMemoryFile(".agents/skills/project-memory/SKILL.md", badSkill, ctx);
    expect(problems).toHaveLength(2);
    expect(problems[0]).toContain("non-portable frontmatter key");
    expect(problems[1]).toContain("must match directory name");
  });
});
