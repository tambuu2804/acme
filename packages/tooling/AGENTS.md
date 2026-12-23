# Repo Tooling (`@repo/tooling`)

Conventions for executable repo-wide gates and CLIs in this package:

- **Zero runtime dependencies:** use `node:*` built-ins only so gates stay sub-second with minimal supply-chain surface.
- **Node 26 direct execution + Vitest:** run scripts directly via `node src/<category>/<script>.ts` (use `.ts` relative import extensions, enabled by `allowImportingTsExtensions`), export pure functions for `*.test.ts`, and guard CLI entry with `resolve(process.argv[1]) === import.meta.filename`.
- **Naming & gate wiring:** group files under `src/<category>/` with self-documenting category names, expose scripts as `<category>:<action>`, and register commit-blocking gates in root [turbo.json](../../turbo.json) as `//#<category>:<action>` (`"cache": false`) under `//#quality`.
- **`git ls-files` safety:** filter `git ls-files --cached --others --exclude-standard` results with `existsSync(...)`, since Git still lists deleted-but-unstaged paths.
- **Suppression self-scan:** [lint-suppressions/check.ts](src/lint-suppressions/check.ts) scans `*.test.ts` files too; construct disable-comment test fixtures dynamically (e.g. `["oxlint", "disable"].join("-")`) so fixtures don't trigger real failures.
