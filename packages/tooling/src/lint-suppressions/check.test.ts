import { describe, expect, it } from "vitest";

import { checkOxlintConfig, checkSuppressionComments, isOxlintConfigFile } from "./check.ts";

const OXLINT_DISABLE = ["oxlint", "disable"].join("-");
const ESLINT_DISABLE = ["eslint", "disable"].join("-");

describe("checkSuppressionComments", () => {
  it("allows a non-locked rule with a 10+ char reason", () => {
    const code = `// ${OXLINT_DISABLE}-next-line max-classes-per-file -- Effect error tags live together\n`;
    expect(checkSuppressionComments("src/example.ts", code)).toStrictEqual([]);
  });

  it("rejects blanket disables without a rule name or reason", () => {
    const problems = checkSuppressionComments("src/example.ts", `// ${OXLINT_DISABLE}-next-line\n`);
    expect(problems).toHaveLength(2);
    expect(problems[0]).toContain("must name the rules");
    expect(problems[1]).toContain("needs a reason");
  });

  it("rejects reasons shorter than 10 characters", () => {
    const code = `// ${OXLINT_DISABLE}-next-line no-console -- temporary\n`;
    const problems = checkSuppressionComments("src/example.ts", code);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("needs a reason");
  });

  it("rejects locked type-safety, comment, and React effect rules with or without plugin prefix", () => {
    const code = [
      `// ${OXLINT_DISABLE}-next-line typescript/no-explicit-any -- trying to bypass strict types`,
      `/* ${ESLINT_DISABLE} no-non-null-assertion -- trying to use bang operator */`,
      `// ${OXLINT_DISABLE}-next-line repo/no-comments -- trying to leave prose comment`,
      `// ${OXLINT_DISABLE}-next-line react/set-state-in-effect -- trying to bypass React compiler rule`,
    ].join("\n");
    const problems = checkSuppressionComments("src/example.ts", code);
    expect(problems).toHaveLength(4);
    expect(problems[0]).toContain("is locked");
    expect(problems[1]).toContain("is locked");
    expect(problems[2]).toContain("is locked");
    expect(problems[3]).toContain("is locked");
  });
});

describe("checkOxlintConfig", () => {
  it("recognizes TS, preset, and legacy JSON oxlint config paths", () => {
    expect(isOxlintConfigFile("oxlint.config.ts")).toBe(true);
    expect(isOxlintConfigFile("apps/web/oxlint.config.ts")).toBe(true);
    expect(isOxlintConfigFile("packages/oxlint-config/src/presets/base.ts")).toBe(true);
    expect(isOxlintConfigFile("packages/ui/.oxlintrc.json")).toBe(true);
    expect(isOxlintConfigFile("packages/ui/src/button.tsx")).toBe(false);
  });

  it("allows turning off non-locked rules", () => {
    const config = 'export default defineConfig({ rules: { "max-lines-per-function": "off" } });';
    expect(checkOxlintConfig("packages/ui/oxlint.config.ts", config)).toStrictEqual([]);
  });

  it("rejects disabling locked rules in oxlint config via off, allow, or 0", () => {
    const config = `export default defineConfig({
      rules: {
        "typescript/no-explicit-any": "off",
        'consistent-type-assertions': [0],
        "repo/no-comments": "allow",
        "react/exhaustive-deps": "off",
      },
    });`;
    const problems = checkOxlintConfig("packages/ui/oxlint.config.ts", config);
    expect(problems).toHaveLength(4);
    expect(problems[0]).toContain("no-explicit-any");
    expect(problems[1]).toContain("consistent-type-assertions");
    expect(problems[2]).toContain("repo/no-comments");
    expect(problems[3]).toContain("exhaustive-deps");
  });
});
