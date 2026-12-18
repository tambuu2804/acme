import { defineConfig, reactLibraryConfig } from "@repo/oxlint-config/react-library";
import type { OxlintConfig } from "@repo/oxlint-config/react-library";

const config: OxlintConfig = defineConfig({
  extends: [reactLibraryConfig],
  env: { browser: true, es2024: true },
});

export default config;
