import { baseConfig, defineConfig } from "./src/presets/base.ts";
import type { OxlintConfig } from "./src/presets/base.ts";

const config: OxlintConfig = defineConfig({
  extends: [baseConfig],
  env: { node: true, es2024: true },
});

export default config;
