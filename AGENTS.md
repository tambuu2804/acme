<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo behaviour varies between versions and may differ from your training data. Before changing Turborepo configuration or commands, read `node_modules/turbo/docs/README.md`, then the relevant pages under `node_modules/turbo/docs/`. These docs match the installed version. Heed deprecation notices.
<!-- END:turborepo-agent-rules -->

## Code quality

- **The gate:** `pnpm check` exits `0` before you finish. While editing, `pnpm lint:file <paths>` gives fast lint + type feedback, and `pnpm check:fix` formats and auto-fixes. The pre-commit hook runs the gate too: fix what it reports.
- **Fix the type, not the check.** Narrow with type guards or `satisfies`, model states as discriminated unions, and validate external data (`JSON.parse`, `fetch`, env) at the boundary. No schema library is chosen yet: ask before adding one. Type-safety rules are locked; any other suppression names its rule and a `-- reason`.
- **Tests:** cover changed behaviour with Vitest (`*.test.ts(x)` beside the code). `expectTypeOf` assertions are checked by `pnpm typecheck`, not Vitest. `packages/ui` and `packages/tooling` have Vitest setups so far.
- **Agent-agnostic tooling:** automation lives in `pnpm` scripts and `.githooks`, documented here, so every agent shares it.
- **Project memory:** read [docs/README.md](docs/README.md) when looking up domain terms, ADRs (`docs/decisions/`), or known gotchas (`docs/solutions/`), or before recording new ones. Portable skills live in [.agents/skills/](.agents/skills/).
- **Oxlint config:** read [packages/oxlint-config/AGENTS.md](packages/oxlint-config/AGENTS.md) when editing Oxlint presets or workspace `.oxlintrc.json` files.
- **Dependencies, workspaces & `oxfmt`:** read [2026-12-14-toolchain-and-dependency-gotchas.md](docs/solutions/build-and-tooling/2026-12-14-toolchain-and-dependency-gotchas.md) when pinning/upgrading dependencies, adding a workspace, editing `.oxfmtrc.json`, or hitting Next.js typegen lint errors.
- **Strictness rules:** read [docs/decisions/0001-rust-grade-strictness.md](docs/decisions/0001-rust-grade-strictness.md) when a strict rule blocks idiomatic code, before loosening any tsconfig flag, lint rule or boundary tag, or when choosing an error-handling or schema library.
