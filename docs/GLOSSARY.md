# Glossary

Canonical terminology shared by humans and coding agents across `acme`. Keep entries short and link to the owning code or doc when relevant.

- **The gate (`bun run check`)**: The single Turborepo quality, typecheck, and test command (`turbo run typegen && turbo run quality typecheck test`) run before finishing work and in `.githooks/pre-commit`. Covers `typegen`, `//#lint`, `//#boundaries`, `//#format`, `//#knip`, `//#lint:suppressions`, `//#agent-memory:check`, and per-package `typecheck` and `test` tasks.
- **Locked rule**: A type-safety Oxlint rule listed in `LOCKED_RULES` ([lint-suppressions/check.ts](../packages/tooling/src/lint-suppressions/check.ts)) that cannot be disabled by inline comments or config files.
- **Memory note**: An atomic Markdown record under [decisions/](decisions/) or [solutions/](solutions/) carrying minimal YAML frontmatter (`status`, `verified_at`, optional `paths` and `superseded_by`), concrete code citations, and explicit rationale.
- **Memory gardening**: Periodic consolidation (via `bun run agent-memory:harvest` and the `memory-garden` skill) that re-verifies stale `paths:`-coupled notes, promotes recurring gotchas into mechanical gates, and deletes obsolete model-workaround rules via a human-reviewed PR.
- **Workspace preset**: A pure JSON config package (`@repo/typescript-config`, `@repo/oxlint-config`) extended by individual workspaces. Executable repo-wide gate scripts live separately in `@repo/tooling`.
