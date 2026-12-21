import { fileURLToPath } from "node:url";

import { defineConfig } from "oxlint";
import type { DummyRuleMap, OxlintConfig } from "oxlint";

import { baseConfig } from "./base.ts";

const youMightNotNeedAnEffectPluginPath = fileURLToPath(
  import.meta.resolve("eslint-plugin-react-you-might-not-need-an-effect"),
);

const reactRestrictionRules = {
  "react/react-in-jsx-scope": "off",
  "react/button-has-type": "error",
  "react/no-danger": "error",
  "react/no-multi-comp": "error",
  "react/no-unknown-property": "error",
  "react/only-export-components": ["error", { allowCompoundComponents: true }],
  "react/no-clone-element": "error",
  "react/no-react-children": "error",
  "react/require-render-return": "error",
  "react/unsupported-syntax": "error",
} satisfies DummyRuleMap;

const youMightNotNeedAnEffectRules = {
  "react-you-might-not-need-an-effect/no-derived-state": "error",
  "react-you-might-not-need-an-effect/no-chain-state-updates": "error",
  "react-you-might-not-need-an-effect/no-event-handler": "error",
  "react-you-might-not-need-an-effect/no-adjust-state-on-prop-change": "error",
  "react-you-might-not-need-an-effect/no-reset-all-state-on-prop-change": "error",
  "react-you-might-not-need-an-effect/no-pass-live-state-to-parent": "error",
  "react-you-might-not-need-an-effect/no-pass-data-to-parent": "error",
  "react-you-might-not-need-an-effect/no-external-store-subscription": "error",
  "react-you-might-not-need-an-effect/no-initialize-state": "error",
} satisfies DummyRuleMap;

export { defineConfig };
export type { OxlintConfig };

export const reactLibraryConfig: OxlintConfig = defineConfig({
  extends: [baseConfig],
  plugins: ["react", "jsx-a11y"],
  jsPlugins: [youMightNotNeedAnEffectPluginPath],
  rules: {
    ...reactRestrictionRules,
    ...youMightNotNeedAnEffectRules,
  },
});
