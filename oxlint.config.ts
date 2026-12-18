import { baseConfig, defineConfig } from "@repo/oxlint-config/base";
import type { OxlintConfig } from "@repo/oxlint-config/base";

const config: OxlintConfig = defineConfig({
  extends: [baseConfig],
  env: { node: true, es2024: true },
  ignorePatterns: ["**/next-env.d.ts", "**/.next/**", "**/dist/**", "**/out/**", "**/build/**"],
  options: {
    typeAware: true,
    typeCheck: true,
    denyWarnings: true,
    reportUnusedDisableDirectives: "error",
  },
});

export default config;
