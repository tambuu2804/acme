# Oxlint Config (`@repo/oxlint-config`)

Rules for editing shared Oxlint presets (`src/presets/{base,react-library,nextjs}.ts`), custom JS plugins (`src/plugins/<namespace>/`), and workspace `oxlint.config.ts` files. For repo-wide `oxfmt`, dependency pinning, `tsrs` lockstep, and adding a workspace, see [2026-12-14-toolchain-and-dependency-gotchas.md](../../docs/solutions/build-and-tooling/2026-12-14-toolchain-and-dependency-gotchas.md).

- Each file uses its **nearest** `oxlint.config.ts`; configs inherit only through `extends`, never from parent directories.
- Import presets and `defineConfig`/`OxlintConfig` from `@repo/oxlint-config/{base,react-library,nextjs}` and pass config objects in `extends: [preset]` (in TS configs, `extends` rejects string paths). Annotate `const config: OxlintConfig = defineConfig(...)` before `export default config` to keep declaration types portable (`TS2883`).
- Root [oxlint.config.ts](../../oxlint.config.ts) holds root-only settings: `options` (`typeAware`, `typeCheck`, `denyWarnings`, `reportUnusedDisableDirectives`) and repo-wide `ignorePatterns`.
- Verified in oxlint 1.97: `extends` inherits `plugins` (unioned), `jsPlugins` (resolve plugin paths to absolute paths via `fileURLToPath(new URL(..., import.meta.url))` so they work from every workspace), `categories`, `rules`, and `overrides`, while `env`, `settings`, and `ignorePatterns` stay local to each workspace's `oxlint.config.ts`.
- Group rules in `src/presets/*.ts` as named `satisfies DummyRuleMap` objects so configs stay self-descriptive with zero comments (linted by `repo/no-comments`).
- Custom AST-only JS plugins live under `src/plugins/<namespace>/` (e.g. `src/plugins/repo/` for repo-wide rules, future `src/plugins/ddd/` for backend/Effect rules), with one rule per file (`rules/<rule>.ts`), co-located `RuleTester` Vitest suites (`rules/<rule>.test.ts` using `src/plugins/create-rule-tester.ts`), and a plugin entrypoint (`index.ts`).
- In an `overrides` entry, `plugins` replaces the inherited list instead of unioning; add a workspace `oxlint.config.ts` rather than using overrides.
- To change locked suppression rules, edit `LOCKED_RULES` in [lint-suppressions/check.ts](../tooling/src/lint-suppressions/check.ts).
