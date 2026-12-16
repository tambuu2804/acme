import { describe, expect, it } from "vitest";

import { checkOxlintConfig, checkSuppressionComments } from "./check.ts";

// Split directive keywords so `//#lint:suppressions` scanning this file doesn't treat test fixtures as real comments.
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

  it("rejects locked type-safety rules with or without plugin prefix", () => {
    const code = [
      `// ${OXLINT_DISABLE}-next-line typescript/no-explicit-any -- trying to bypass strict types`,
      `/* ${ESLINT_DISABLE} no-non-null-assertion -- trying to use bang operator */`,
    ].join("\n");
    const problems = checkSuppressionComments("src/example.ts", code);
    expect(problems).toHaveLength(2);
    expect(problems[0]).toContain("is locked");
    expect(problems[1]).toContain("is locked");
  });
});

describe("checkOxlintConfig", () => {
  it("allows turning off non-locked rules", () => {
    const config = '{ "rules": { "max-lines-per-function": "off" } }';
    expect(checkOxlintConfig("packages/ui/.oxlintrc.json", config)).toStrictEqual([]);
  });

  it("rejects disabling locked rules in oxlint config", () => {
    const config = `{
      "rules": {
        "typescript/no-explicit-any": "off",
        "consistent-type-assertions": [0]
      }
    }`;
    const problems = checkOxlintConfig("packages/ui/.oxlintrc.json", config);
    expect(problems).toHaveLength(2);
    expect(problems[0]).toContain("no-explicit-any");
    expect(problems[1]).toContain("consistent-type-assertions");
  });
});
