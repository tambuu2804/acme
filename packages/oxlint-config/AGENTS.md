# Oxlint Config (`@repo/oxlint-config`)

Rules for editing shared Oxlint presets (`base.json`, `react-library.json`, `nextjs.json`) and workspace `.oxlintrc.json` files. For repo-wide `oxfmt`, dependency pinning, `tsrs` lockstep, and adding a workspace, see [2026-12-14-toolchain-and-dependency-gotchas.md](../../docs/solutions/build-and-tooling/2026-12-14-toolchain-and-dependency-gotchas.md).

- Each file uses its **nearest** `.oxlintrc.json`; configs inherit only through `extends`, never from parent directories.
- Write file paths in `extends` (`./node_modules/@repo/oxlint-config/<preset>.json`, declared as a `workspace:*` devDependency); package specifiers are rejected.
- Root `.oxlintrc.json` holds root-only settings: `options` (`typeAware`, `typeCheck`, `denyWarnings`, `reportUnusedDisableDirectives`) and repo-wide `ignorePatterns`.
- Verified in oxlint 1.97: `extends` inherits `plugins` (unioned), `categories`, `rules`, and `overrides`, while `env`, `settings`, and `ignorePatterns` stay local to each workspace's `.oxlintrc.json`.
- In an `overrides` entry, `plugins` replaces the inherited list instead of unioning; add a workspace `.oxlintrc.json` rather than using overrides.
- To change locked suppression rules, edit `LOCKED_RULES` in [lint-suppressions/check.ts](../tooling/src/lint-suppressions/check.ts).
