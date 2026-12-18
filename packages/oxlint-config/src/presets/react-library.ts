import { defineConfig } from "oxlint";
import type { DummyRuleMap, OxlintConfig } from "oxlint";

import { baseConfig } from "./base.ts";

const reactRestrictionRules = {
  "react/react-in-jsx-scope": "off",
  "react/button-has-type": "error",
  "react/no-danger": "error",
  "react/no-multi-comp": "error",
  "react/only-export-components": ["error", { allowCompoundComponents: true }],
  "react/no-clone-element": "error",
  "react/no-react-children": "error",
} satisfies DummyRuleMap;

export { defineConfig };
export type { OxlintConfig };

export const reactLibraryConfig: OxlintConfig = defineConfig({
  extends: [baseConfig],
  plugins: ["react", "jsx-a11y"],
  rules: {
    ...reactRestrictionRules,
  },
});
