import { createRuleTester } from "../../create-rule-tester.ts";
import { noCommentsRule } from "./no-comments.ts";

const OXLINT_DISABLE = ["oxlint", "disable"].join("-");
const ESLINT_DISABLE = ["eslint", "disable"].join("-");

const ruleTester = createRuleTester();

ruleTester.run("no-comments", noCommentsRule, {
  valid: [
    {
      name: "code without comments",
      filename: "example.ts",
      code: 'export const greeting = "https://example.com/path";\n',
    },
    {
      name: "shebang line",
      filename: "cli.ts",
      code: "#!/usr/bin/env node\nexport const ok = true;\n",
    },
    {
      name: "oxlint-disable-next-line directive",
      filename: "example.ts",
      code: `// ${OXLINT_DISABLE}-next-line no-console -- CLI entry prints output\nconsole.log("ok");\n`,
    },
    {
      name: "eslint-disable block directive with enable",
      filename: "example.ts",
      code: `/* ${ESLINT_DISABLE} no-console -- CLI output */\nconsole.log("ok");\n/* eslint-enable no-console */\n`,
    },
    {
      name: "@ts-expect-error directive",
      filename: "example.ts",
      code: "// @ts-expect-error deliberate type test for strictness\nexport const value: number = 1;\n",
    },
    {
      name: "triple-slash reference directive",
      filename: "next-env.d.ts",
      code: '/// <reference types="next" />\nexport {};\n',
    },
    {
      name: "single-tag JS @type annotation in .js file",
      filename: "next.config.js",
      code: '/** @type {import("next").NextConfig} */\nconst config = {};\nexport default config;\n',
    },
    {
      name: "JSX with URLs and slash text but no comments",
      filename: "example.tsx",
      code: 'export function Link() {\n  return <a href="https://example.com/a/b">a // b</a>;\n}\n',
    },
  ],
  invalid: [
    {
      name: "inline // comment",
      filename: "example.ts",
      code: "// explain workaround\nexport const x = 1;\n",
      errors: [{ messageId: "bannedComment" }],
    },
    {
      name: "trailing // comment",
      filename: "example.ts",
      code: "export const x = 1; // magic number\n",
      errors: [{ messageId: "bannedComment" }],
    },
    {
      name: "block comment",
      filename: "example.ts",
      code: "/* block note */\nexport const x = 1;\n",
      errors: [{ messageId: "bannedComment" }],
    },
    {
      name: "JSDoc comment in TypeScript file",
      filename: "example.ts",
      code: "/** Returns the input. */\nexport function id(x: number): number { return x; }\n",
      errors: [{ messageId: "bannedComment" }],
    },
    {
      name: "@type JSDoc comment in TypeScript file",
      filename: "example.ts",
      code: "/** @type {number} */\nexport const x = 1;\n",
      errors: [{ messageId: "bannedComment" }],
    },
    {
      name: "prose JSDoc comment in JS file",
      filename: "next.config.js",
      code: "/** Next config notes */\nexport default {};\n",
      errors: [{ messageId: "bannedComment" }],
    },
    {
      name: "multi-line @type JSDoc with extra prose in JS file",
      filename: "next.config.js",
      code: '/**\n * Extra rationale\n * @type {import("next").NextConfig}\n */\nexport default {};\n',
      errors: [{ messageId: "bannedComment" }],
    },
    {
      name: "arbitrary triple-slash prose",
      filename: "example.ts",
      code: "/// just a triple-slash comment\nexport const x = 1;\n",
      errors: [{ messageId: "bannedComment" }],
    },
    {
      name: "@ts-ignore comment",
      filename: "example.ts",
      code: "// @ts-ignore bypass error\nexport const x = 1;\n",
      errors: [{ messageId: "bannedComment" }],
    },
    {
      name: "oxlint-enable with trailing prose",
      filename: "example.ts",
      code: "// oxlint-enable here is a hidden essay\nexport const x = 1;\n",
      errors: [{ messageId: "bannedComment" }],
    },
    {
      name: "oxfmt-ignore comment",
      filename: "example.ts",
      code: "// oxfmt-ignore\nexport const x = 1;\n",
      errors: [{ messageId: "bannedComment" }],
    },
    {
      name: "JSX block comment",
      filename: "example.tsx",
      code: "export function View() {\n  return <div>{/* render header */}</div>;\n}\n",
      errors: [{ messageId: "bannedComment" }],
    },
  ],
});
