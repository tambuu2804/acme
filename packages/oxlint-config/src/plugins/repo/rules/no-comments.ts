import type { RuleTester } from "oxlint/plugins-dev";

export type OxlintRule = Parameters<RuleTester["run"]>[1];

export interface CommentLike {
  readonly type: "Line" | "Block" | "Shebang";
  readonly value: string;
}

const JS_FILE_EXTENSION = /\.[cm]?js$/iu;
const LINT_DISABLE_DIRECTIVE = /^(?:oxlint|eslint)-disable(?:-next-line|-line)?(?:\s|$)/u;
const LINT_ENABLE_DIRECTIVE = /^(?:oxlint|eslint)-enable(?:\s+[\w@/-]+(?:\s*,\s*[\w@/-]+)*)?$/u;
const TS_EXPECT_ERROR_DIRECTIVE = /^@ts-expect-error(?:\s|$)/u;
const TRIPLE_SLASH_REFERENCE =
  /^\/\s*<reference\s+(?:path|types|lib|no-default-lib)\s*=\s*"[^"]+"\s*\/>\s*$/u;
const JS_JSDOC_TYPE_TAG = /^\*\s*@type\s+\{[^\n*]+\}\s*$/u;

export function isAllowedComment(comment: CommentLike, filename: string): boolean {
  if (comment.type === "Shebang") {
    return true;
  }

  const trimmed = comment.value.trim();

  if (LINT_DISABLE_DIRECTIVE.test(trimmed) || LINT_ENABLE_DIRECTIVE.test(trimmed)) {
    return true;
  }

  if (TS_EXPECT_ERROR_DIRECTIVE.test(trimmed)) {
    return true;
  }

  if (comment.type === "Line" && TRIPLE_SLASH_REFERENCE.test(comment.value)) {
    return true;
  }

  if (
    comment.type === "Block" &&
    JS_FILE_EXTENSION.test(filename) &&
    JS_JSDOC_TYPE_TAG.test(comment.value)
  ) {
    return true;
  }

  return false;
}

export const noCommentsRule: OxlintRule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Keep code self-descriptive as the single source of truth by rejecting non-directive comments.",
    },
    messages: {
      bannedComment:
        "Code is the single source of truth: delete this comment and make the code self-descriptive via naming, types, extracted helpers, or tests. Reserve docs/decisions/ and docs/solutions/ for cross-cutting rationale.",
    },
    schema: [],
  },
  create(context) {
    return {
      Program(): void {
        for (const comment of context.sourceCode.getAllComments()) {
          if (!isAllowedComment(comment, context.filename)) {
            context.report({
              loc: comment.loc,
              messageId: "bannedComment",
            });
          }
        }
      },
    };
  },
};
