import { defineConfig } from "oxlint";
import type { OxlintConfig } from "oxlint";

import { reactLibraryConfig } from "./react-library.ts";

export { defineConfig };
export type { OxlintConfig };

export const nextjsConfig: OxlintConfig = defineConfig({
  extends: [reactLibraryConfig],
  plugins: ["nextjs"],
});
