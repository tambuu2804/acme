---
status: active
verified_at: 2026-12-24
paths:
  - "bunfig.toml"
  - "oxfmt.config.ts"
  - "package.json"
  - "turbo.json"
---

# Toolchain, Dependency & Workspace Gotchas

Repo-wide operational rules and non-obvious toolchain landmines that live outside Oxlint preset inheritance ([packages/oxlint-config/AGENTS.md](../../../packages/oxlint-config/AGENTS.md)).

## Dependencies & tool lockstep

- **Pin exact versions (`1.2.3`) everywhere** — the repo uses no `^` or `~` ranges.
- **Bump `typescript`, `tsrs`, and `oxlint` together as one lockstep set:** match `typescript` in every workspace to `bunx tsrs --version` so `oxlint`/`tsrs` and `next build` type-check identically (`tsrs` pins `X.Y.1-rc` while on `X.Y.0-rc.N` and `X.Y.2` from `X.Y.0`, per the `tsrs` README "Versioning").
- **Bun install policy ([bunfig.toml](../../../bunfig.toml)):** `linker = "isolated"`, `exact = true`, `auto = "disable"`, and `minimumReleaseAge = "3d"` enforce pnpm-grade dependency isolation and supply-chain safety without silent auto-installs. When `minimumReleaseAge` rejects a newly published package version, pick the newest version old enough to pass rather than adding `minimumReleaseAgeExcludes` entries.
- **Avoid Bun built-in subcommand collisions:** invoke repo scripts as `bun run <script>` (especially `bun run test`, `bun run check`, `bun run lint`, and `bun run build`) so Bun never runs its built-in test runner, type checker, or linter instead of `package.json` scripts.

## Adding a workspace

1. Add a workspace `oxlint.config.ts` (extending its `@repo/oxlint-config/*` preset object, with its own `env`), `tsconfig.json`, and `turbo.json` tag (add `"deploy:docker"` + a `Dockerfile` if the workspace ships as a container); without `oxlint.config.ts`, files fall back to root [oxlint.config.ts](../../../oxlint.config.ts) (`baseConfig` only).
2. Add `"typecheck": "tsrs --noEmit"` to the workspace's `scripts` and pin `"tsrs"` (lockstep with `typescript`) in its `devDependencies` (`linker = "isolated"` requires per-workspace declaration, and `oxlint --type-check` skips `ignorePatterns`, so per-package `typecheck` checks whole tsconfig programs in parallel via Turborepo).
3. Add a `test` script (`vitest run`) once the workspace has tests.
4. Done when `bun run check` exits `0` with the new workspace automatically covered by `typecheck` and `//#boundaries` (no root `package.json`, root `turbo.json`, or `.github/workflows/` edits needed).

## Formatting (`oxfmt`) & direct `oxlint`

- Configure formatting options in [oxfmt.config.ts](../../../oxfmt.config.ts); `oxfmt` ignores `.prettierrc` and rejects Prettier CLI flags such as `--no-semi`.
- Quote glob arguments when invoking `oxfmt` directly (e.g. `bunx oxfmt "apps/**/*.ts"`) so the shell passes them through unexpanded.
- Before running `oxlint` or `bun run lint:file` directly after Next.js route changes, run `bunx turbo run typegen` so `.next/types` is current (`bun run check` runs `typegen` automatically via [turbo.json](../../../turbo.json)).

## Rationale & retirement trigger

- Kept here because repo-wide `oxfmt` (`oxfmt.config.ts` at root) and Bun workspace rules are repo-wide rather than Oxlint-package concerns.
- Retire individual items if `oxlint --type-check` covers whole tsconfig programs.
