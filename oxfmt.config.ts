import { defineConfig } from "oxfmt";

export default defineConfig({
  printWidth: 100,
  tabWidth: 2,
  useTabs: false,
  semi: true,
  singleQuote: false,
  trailingComma: "all",
  endOfLine: "lf",
  sortPackageJson: true,
  sortImports: true,
  jsdoc: true,
  ignorePatterns: [
    "pnpm-lock.yaml",
    "**/next-env.d.ts",
    "**/.next/**",
    "**/dist/**",
    "**/out/**",
    "**/build/**",
    "**/.turbo/**",
  ],
});
