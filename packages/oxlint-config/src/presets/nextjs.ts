import { defineConfig } from "oxlint";
import type { OxlintConfig } from "oxlint";

import { reactLibraryConfig } from "./react-library.ts";

const nextjsRouteExportNames = [
  "metadata",
  "generateMetadata",
  "viewport",
  "generateViewport",
  "generateStaticParams",
  "dynamic",
  "dynamicParams",
  "revalidate",
  "fetchCache",
  "runtime",
  "preferredRegion",
  "maxDuration",
  "experimental_ppr",
  "instant",
  "prefetch",
];

export { defineConfig };
export type { OxlintConfig };

export const nextjsConfig: OxlintConfig = defineConfig({
  extends: [reactLibraryConfig],
  plugins: ["nextjs"],
  rules: {
    "react/only-export-components": [
      "error",
      {
        allowCompoundComponents: true,
        allowExportNames: nextjsRouteExportNames,
      },
    ],
  },
});
