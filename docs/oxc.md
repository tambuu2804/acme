# Oxc Tooling (Oxlint, Oxfmt, tsrs)

This repository uses `oxlint` (with `tsrs`) for linting and TypeScript type-checking, and `oxfmt` for formatting, orchestrated as Turborepo root tasks (`pnpm check` and `pnpm check:fix`).

## Linting & type-checking (`oxlint` + `tsrs`)

- `.oxlintrc.json` enables `typeAware`, `typeCheck`, and `denyWarnings` at the root — there is no separate `tsc` `check-types` script.
- For compact diagnostics directly, run `pnpm exec oxlint --format=agent .`. Run `pnpm turbo run typegen` first if Next.js routes changed so `.next/types` is up to date.
- `oxlint --type-check` only type-checks files linted by `oxlint` (paths in `ignorePatterns` are skipped; `next build` still runs full type-checking for Next.js apps).
- When editing `.oxlintrc.json` overrides, note that `overrides[].plugins` replaces (rather than merges with) top-level `plugins`, and `settings` (such as `settings.next.rootDir`) must stay at the top level.

## Formatting (`oxfmt`)

- Let `oxfmt` own all formatting and accept its output as canonical — it intentionally diverges from Prettier in places.
- `oxfmt` rewrites files in place by default; pass `--check` to verify without writing.
- Configure formatting options in `.oxfmtrc.json` rather than CLI flags (flags like `--no-semi` are unsupported, and `.prettierrc` is ignored).
- Quote glob arguments so the shell does not expand them (e.g., `pnpm exec oxfmt "apps/**/*.ts"`).
