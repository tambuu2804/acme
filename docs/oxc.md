# Oxc Tooling (Oxlint, Oxfmt, tsrs)

This repository uses `oxlint` (with `tsrs`) for linting and TypeScript type-checking, and `oxfmt` for formatting, orchestrated as Turborepo root tasks (`pnpm check` and `pnpm check:fix`).

## Linting & type-checking (`oxlint` + `tsrs`)

- Config is layered like `tsconfig.json`:
  - Rules live in `@repo/oxlint-config` (`packages/oxlint-config`): `base.json` holds the strictness rules, `react-library.json` extends it with React rules, and `nextjs.json` extends that with Next.js rules.
  - Each workspace has its own `.oxlintrc.json` that extends its preset through `./node_modules/@repo/oxlint-config/<preset>.json` (declared as a `workspace:*` devDependency). `.oxlintrc.json` accepts only file paths in `extends`, not package names.
  - The root `.oxlintrc.json` holds what Oxlint honours only there: `options` (`typeAware`, `typeCheck`, `denyWarnings`, `reportUnusedDisableDirectives`), plus repo-wide `ignorePatterns`.
- Each file uses its **nearest** `.oxlintrc.json`. Configs don't merge with their parent directory's; they inherit only through `extends`.
- Verified in oxlint 1.97: `extends` inherits `plugins` (unioned), `categories`, `rules` and `overrides`, but **not** `env`, `settings` or `ignorePatterns`. Put those in the workspace's own config. A new workspace needs a `.oxlintrc.json`, or it falls back to the root config and gets only `base.json`.
- `.oxlintrc.json` files accept comments, so group and explain rules in the presets.
- For compact diagnostics directly, run `pnpm exec oxlint --format=agent .`. Run `pnpm turbo run typegen` first if Next.js routes changed so `.next/types` is up to date.
- `pnpm check` also runs `//#suppressions` (`packages/oxlint-config/src/check-suppressions.ts`): disable comments need rules and a `-- reason`, and locked rules can't be disabled in comments or configs. Edit `LOCKED` there to change the list.
- **Adding a workspace:** add its `.oxlintrc.json` (extending a preset, with its own `env`), a `tsconfig.json`, a `turbo.json` tag, a `tsrs --noEmit -p <dir>` entry in the root `typecheck` script, and a `test` script (`vitest run`) once it has tests.
- `oxlint --type-check` only type-checks files linted by `oxlint` (paths in `ignorePatterns` are skipped), so `pnpm typecheck` (`tsrs --noEmit` per workspace, part of `pnpm check`) checks whole tsconfig programs. Add new workspaces to that script.
- `typescript`, `tsrs` and `oxlint` are one pinned set; bump them together, never with `^`.
  - `typescript` (every workspace) matches the TypeScript version `tsrs` ports (`pnpm exec tsrs --version`), so `oxlint`/`tsrs` and `next build` type-check identically. tsrs pins `X.Y.1-rc` while on `X.Y.0-rc.N` and `X.Y.2` from `X.Y.0` (tsrs README "Versioning").
- **Adding or upgrading dependencies:** pin exact versions (the repo has no `^`/`~` ranges). pnpm's `minimumReleaseAge` policy rejects packages published too recently: pick the newest version old enough to pass rather than adding `minimumReleaseAgeExclude` entries. `pnpm install` may add those entries itself, so review `pnpm-workspace.yaml` after installs.
- In an `overrides` entry, `plugins` replaces the inherited list rather than adding to it. Prefer a workspace-level config over an override.

## Formatting (`oxfmt`)

- Let `oxfmt` own all formatting and accept its output as canonical — it intentionally diverges from Prettier in places.
- `oxfmt` rewrites files in place by default; pass `--check` to verify without writing.
- Configure formatting options in `.oxfmtrc.json` rather than CLI flags (flags like `--no-semi` are unsupported, and `.prettierrc` is ignored).
- Quote glob arguments so the shell does not expand them (e.g., `pnpm exec oxfmt "apps/**/*.ts"`).
