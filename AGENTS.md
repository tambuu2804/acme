<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo behaviour varies between versions and may differ from your training data. Before changing Turborepo configuration or commands, read `node_modules/turbo/docs/README.md`, then the relevant pages under `node_modules/turbo/docs/`. These docs match the installed version. Heed deprecation notices.
<!-- END:turborepo-agent-rules -->

## Code quality

- **The gate:** `pnpm check` exits `0` before you finish. While editing, `pnpm lint:file <paths>` gives fast lint + type feedback, and `pnpm check:fix` formats and auto-fixes. The pre-commit hook runs the gate too: fix what it reports.
- **Fix the type, not the check.** Narrow with type guards or `satisfies`, model states as discriminated unions, and validate external data (`JSON.parse`, `fetch`, env) at the boundary. No schema library is chosen yet: ask before adding one. Type-safety rules are locked; any other suppression names its rule and a `-- reason`.
- **Tests:** cover changed behaviour with Vitest (`*.test.ts(x)` beside the code). `expectTypeOf` assertions are checked by `pnpm typecheck`, not Vitest. Only `packages/ui` has a test setup so far.
- **Agent-agnostic tooling:** automation lives in `pnpm` scripts and `.githooks`, documented here, so every agent shares it.
- Read [docs/oxc.md](docs/oxc.md) when changing lint, format or type-check config, adding or upgrading dependencies, adding a workspace, or debugging a gate failure.
- Read [docs/rust-grade-strictness.md](docs/rust-grade-strictness.md) when a strict rule blocks idiomatic code, before loosening any tsconfig flag, lint rule or boundary tag, or when choosing an error-handling or schema library.
