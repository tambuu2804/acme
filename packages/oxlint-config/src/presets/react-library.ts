import { defineConfig } from "oxlint";
import type { OxlintConfig } from "oxlint";

import { baseConfig } from "./base.ts";

export { defineConfig };
export type { OxlintConfig };

export const reactLibraryConfig: OxlintConfig = defineConfig({
  extends: [baseConfig],
  plugins: ["react", "jsx-a11y"],
  rules: {
    "react/react-in-jsx-scope": "off",
  },
});
