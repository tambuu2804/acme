import { defineConfig, nextjsConfig } from "@repo/oxlint-config/nextjs";
import type { OxlintConfig } from "@repo/oxlint-config/nextjs";

const config: OxlintConfig = defineConfig({
  extends: [nextjsConfig],
  env: { browser: true, node: true, es2024: true },
});

export default config;
