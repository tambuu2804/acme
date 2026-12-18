---
status: active
verified_at: 2026-12-18
paths:
  - "oxfmt.config.ts"
  - "package.json"
  - "pnpm-workspace.yaml"
  - "turbo.json"
---

# Toolchain, Dependency & Workspace Gotchas

Repo-wide operational rules and non-obvious toolchain landmines that live outside Oxlint preset inheritance ([packages/oxlint-config/AGENTS.md](../../../packages/oxlint-config/AGENTS.md)).

## Dependencies & tool lockstep

- **Pin exact versions (`1.2.3`) everywhere** — the repo uses no `^` or `~` ranges.
- **Bump `typescript`, `tsrs`, and `oxlint` together as one lockstep set:** match `typescript` in every workspace to `pnpm exec tsrs --version` so `oxlint`/`tsrs` and `next build` type-check identically (`tsrs` pins `X.Y.1-rc` while on `X.Y.0-rc.N` and `X.Y.2` from `X.Y.0`, per the `tsrs` README "Versioning").
- **`pnpm` `minimumReleaseAge` gotcha:** when `pnpm` rejects a newly published package version, pick the newest version old enough to pass rather than adding `minimumReleaseAgeExclude` entries. `pnpm install` may append `minimumReleaseAgeExclude` entries itself, so review [pnpm-workspace.yaml](../../../pnpm-workspace.yaml) after installs.

## Adding a workspace

1. Add a workspace `oxlint.config.ts` (extending its `@repo/oxlint-config/*` preset object, with its own `env`), `tsconfig.json`, and `turbo.json` tag; without `oxlint.config.ts`, files fall back to root [oxlint.config.ts](../../../oxlint.config.ts) (`baseConfig` only).
2. Add `tsrs --noEmit -p <dir>` to the root `typecheck` script in [package.json](../../../package.json) (`oxlint --type-check` skips `ignorePatterns`, so `pnpm typecheck` checks whole tsconfig programs).
3. Add a `test` script (`vitest run`) once the workspace has tests.
4. Done when `pnpm check` exits `0` with the new workspace covered by `//#typecheck` and `//#boundaries`.

## Formatting (`oxfmt`) & direct `oxlint`

- Configure formatting options in [oxfmt.config.ts](../../../oxfmt.config.ts); `oxfmt` ignores `.prettierrc` and rejects Prettier CLI flags such as `--no-semi`.
- Quote glob arguments when invoking `oxfmt` directly (e.g. `pnpm exec oxfmt "apps/**/*.ts"`) so the shell passes them through unexpanded.
- Before running `oxlint` or `pnpm lint:file` directly after Next.js route changes, run `pnpm turbo run typegen` so `.next/types` is current (`pnpm check` runs `typegen` automatically via [turbo.json](../../../turbo.json)).

## Rationale & retirement trigger

- Kept here because repo-wide `oxfmt` (`oxfmt.config.ts` at root) and `pnpm`/workspace rules are repo-wide rather than Oxlint-package concerns.
- Retire individual items if `oxlint --type-check` covers whole tsconfig programs or `pnpm` stops auto-editing `pnpm-workspace.yaml`.
