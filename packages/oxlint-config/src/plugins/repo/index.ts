import { noCommentsRule } from "./rules/no-comments.ts";
import type { OxlintRule } from "./rules/no-comments.ts";

interface OxlintPlugin {
  readonly meta: {
    readonly name: string;
  };
  readonly rules: Readonly<Record<string, OxlintRule>>;
}

const repoPlugin: OxlintPlugin = {
  meta: {
    name: "repo",
  },
  rules: {
    "no-comments": noCommentsRule,
  },
};

export default repoPlugin;
