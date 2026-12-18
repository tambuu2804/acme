import { baseConfig, defineConfig } from "@repo/oxlint-config/base";
import type { OxlintConfig } from "@repo/oxlint-config/base";

const config: OxlintConfig = defineConfig({
  extends: [baseConfig],
  env: { node: true, es2024: true },
});

export default config;
