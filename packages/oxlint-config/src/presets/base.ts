import { fileURLToPath } from "node:url";

import { defineConfig } from "oxlint";
import type { DummyRuleMap, OxlintConfig } from "oxlint";

const repoPluginPath = fileURLToPath(new URL("../plugins/repo/index.ts", import.meta.url));

const noiseRules = {
  "typescript/prefer-readonly-parameter-types": "off",
  "max-lines-per-function": "off",
  "import/no-unassigned-import": ["error", { allow: ["**/*.css"] }],
} satisfies DummyRuleMap;

const anyHoleRules = {
  "typescript/no-explicit-any": "error",
  "eslint/no-restricted-properties": [
    "error",
    {
      object: "JSON",
      property: "parse",
      message: "Parse untrusted JSON through a schema so the result is not `any`.",
    },
  ],
} satisfies DummyRuleMap;

const escapeHatchRules = {
  "typescript/no-non-null-assertion": "error",
  "typescript/consistent-type-assertions": ["error", { assertionStyle: "never" }],
  "typescript/ban-ts-comment": [
    "error",
    {
      "ts-expect-error": "allow-with-description",
      "ts-ignore": true,
      "ts-nocheck": true,
      "ts-check": false,
      minimumDescriptionLength: 10,
    },
  ],
  "unicorn/no-abusive-eslint-disable": "error",
} satisfies DummyRuleMap;

const exhaustivenessRules = {
  "typescript/switch-exhaustiveness-check": [
    "error",
    {
      allowDefaultCaseForExhaustiveSwitch: false,
      considerDefaultExhaustiveForUnions: false,
      requireDefaultForNonUnion: true,
    },
  ],
} satisfies DummyRuleMap;

const nullAndConditionRules = {
  "typescript/no-unnecessary-condition": "error",
  "typescript/use-unknown-in-catch-callback-variable": "error",
} satisfies DummyRuleMap;

const signatureAndModuleRules = {
  "typescript/explicit-module-boundary-types": "error",
  "typescript/consistent-type-imports": "error",
  "import/no-cycle": "error",
} satisfies DummyRuleMap;

const mutabilityRules = {
  "eslint/prefer-const": "error",
  "eslint/no-var": "error",
  "eslint/no-param-reassign": ["error", { props: true }],
  "typescript/prefer-readonly": "error",
} satisfies DummyRuleMap;

const varianceRules = {
  "typescript/method-signature-style": ["error", "property"],
} satisfies DummyRuleMap;

const numberRules = {
  "eslint/no-implicit-coercion": "error",
  "unicorn/prefer-number-properties": "error",
  "typescript/prefer-reduce-type-parameter": "error",
} satisfies DummyRuleMap;

const mustUseRules = {
  "typescript/no-floating-promises": ["error", { checkThenables: true }],
} satisfies DummyRuleMap;

const commentRules = {
  "repo/no-comments": "error",
} satisfies DummyRuleMap;

const structureAndHygieneRules = {
  "oxc/no-barrel-file": "error",
  "eslint/complexity": ["error", { max: 20 }],
  "eslint/no-console": "error",
  "eslint/no-empty": "error",
  "eslint/no-empty-function": "error",
  "eslint/no-alert": "error",
  "typescript/no-empty-object-type": "error",
  "typescript/no-import-type-side-effects": "error",
  "unicorn/prefer-node-protocol": "error",
  "unicorn/no-document-cookie": "error",
  "unicorn/no-process-exit": "error",
} satisfies DummyRuleMap;

export { defineConfig };
export type { OxlintConfig };

export const baseConfig: OxlintConfig = defineConfig({
  plugins: ["typescript", "unicorn", "oxc", "import", "promise", "vitest"],
  jsPlugins: [repoPluginPath],
  categories: {
    correctness: "error",
    suspicious: "error",
    perf: "warn",
    pedantic: "warn",
  },
  rules: {
    ...noiseRules,
    ...anyHoleRules,
    ...escapeHatchRules,
    ...exhaustivenessRules,
    ...nullAndConditionRules,
    ...signatureAndModuleRules,
    ...mutabilityRules,
    ...varianceRules,
    ...numberRules,
    ...mustUseRules,
    ...commentRules,
    ...structureAndHygieneRules,
  },
});
