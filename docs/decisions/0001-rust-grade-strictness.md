---
status: active
verified_at: 2026-12-23
paths:
  - "oxlint.config.ts"
  - "oxfmt.config.ts"
  - ".githooks/pre-commit"
  - "packages/typescript-config/**"
  - "packages/oxlint-config/**"
  - "packages/tooling/src/lint-suppressions/**"
  - "turbo.json"
---

# 0001: Rust-Grade Strictness

This repo aims to catch agent mistakes at check time, the way `rustc` and Clippy do. This note is the single source of truth for **what is enforced, why, what was evaluated but not adopted (Effect, §3), and where TypeScript still falls short**. Read it before loosening any tsconfig flag, oxlint rule or boundary tag. Day-to-day coding rules live in [AGENTS.md](../../AGENTS.md); tool mechanics live in [packages/oxlint-config/AGENTS.md](../../packages/oxlint-config/AGENTS.md).

State as of 2026-12-23. Toolchain: TypeScript 7.1.1-rc, `tsrs` 7.1.0-rc.3, `oxlint` 1.97.0 (type-aware, `typeCheck`, `denyWarnings`), `oxfmt` 0.82.0, Turborepo 2.11.14, Bun 1.5.0 (package manager, isolated linker), Next.js 16.3.8.

## The gate

`bun run check` (`turbo run quality test`) is the equivalent of `cargo clippy -D warnings && cargo fmt --check && cargo test`. It runs:

| Task                    | Command                                           | Rust analogue                                                      |
| ----------------------- | ------------------------------------------------- | ------------------------------------------------------------------ |
| `//#lint`               | `oxlint .`                                        | `cargo clippy -D warnings` (lint and type-check in one run)        |
| `//#typecheck`          | `tsrs --noEmit -p <each workspace>`               | `cargo check`. Covers files oxlint skips, such as `next.config.js` |
| `//#boundaries`         | `turbo boundaries`                                | Crate dependency graph                                             |
| `//#knip`               | `knip --treat-config-hints-as-errors`             | `dead_code` / unused exports, files, and dependencies              |
| `//#format`             | `oxfmt --check`                                   | `cargo fmt --check`                                                |
| `//#lint:suppressions`  | `packages/tooling/src/lint-suppressions/check.ts` | `#![forbid]` + `clippy::allow_attributes_without_reason` (§2)      |
| `//#agent-memory:check` | `packages/tooling/src/agent-memory/check.ts`      | Mechanical integrity for `AGENTS.md`, `docs/`, `.agents/skills/`   |
| `test` (per package)    | `vitest run`                                      | `cargo test`; type-level tests run in `//#typecheck`               |

- **Every warning fails.** `denyWarnings: true` is the equivalent of `#![deny(warnings)]`. `reportUnusedDisableDirectives: "error"` makes a stale suppression fail too.
- **Commits hit the same gate:** `.githooks/pre-commit` runs `bun run check`. `bun install` sets `core.hooksPath` through the root `prepare` script.
- **Agent-agnostic by design.** The repo commits no agent-specific config. The contract every agent follows is [AGENTS.md](../../AGENTS.md) plus `package.json` scripts (`bun run <script>`):
  - `bun run lint:file <paths>` gives per-file lint and type-check feedback in a compact format (about 0.6 s) for after each edit;
  - `bun run check` is the full gate before finishing;
  - the pre-commit hook enforces it whatever wrote the code.
  - Developers can wire their own agent's hooks to these scripts in their personal, uncommitted agent settings, e.g. run `bun run lint:file` after edits and `bun run check` before the agent stops.

## Mapping

| Rust mechanism                                 | Prevents                   | Enforced here by                                                                                                                                 | Status                                    |
| ---------------------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------- |
| `Option<T>`, no null                           | Null derefs                | `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `no-non-null-assertion`, `strict-boolean-expressions`                        | on                                        |
| `Result` + `?`                                 | Hidden error paths         | Discriminated-union results by convention; Effect evaluated (§3)                                                                                 | convention                                |
| `#[must_use]`                                  | Dropped results            | `no-floating-promises`, `no-misused-promises` (Promises only)                                                                                    | partial                                   |
| Exhaustive `match` (E0004)                     | Unhandled variants         | `switch-exhaustiveness-check` with no `default` loophole, `noFallthroughCasesInSwitch`, `noImplicitReturns`                                      | on                                        |
| No implicit `any` or coercion                  | Type confusion             | `noImplicitAny`, `no-explicit-any`, `no-unsafe-*`, `restrict-plus-operands`, `restrict-template-expressions`                                     | on                                        |
| `serde` at boundaries                          | Unchecked external data    | `JSON.parse` banned; `no-unsafe-*` on `any` results. No schema library chosen yet (Effect Schema in §3)                                          | partial                                   |
| Newtypes                                       | Mixing IDs and units       | Brand + type predicate (§4)                                                                                                                      | convention                                |
| `let` vs `let mut`                             | Accidental mutation        | `prefer-const`, `no-var`, `no-param-reassign` (`props: true`), `prefer-readonly`                                                                 | partial: `readonly` is shallow            |
| Traits + explicit wiring                       | Hidden dependencies        | Explicit parameters; Effect `R` channel evaluated (§3)                                                                                           | convention                                |
| `pub` / `pub(crate)`                           | Reaching into internals    | Explicit `package.json` `exports`; `isolatedDeclarations` and `explicit-module-boundary-types` for signatures                                    | on                                        |
| Crate graph, no cycles                         | Coupling and cycles        | `turbo boundaries` + tags, `import/no-cycle`                                                                                                     | on                                        |
| `#![forbid(unsafe_code)]`, `unsafe` + `SAFETY` | Unaudited holes            | Ban `as`, `!`, `@ts-ignore`, `@ts-nocheck`, blanket disables; every suppression names its rule and a `-- reason`; locked rules can't be disabled | on (`//#lint:suppressions`)               |
| `Cargo.lock` + `--locked`                      | Non-reproducible builds    | `bun.lock`, exact pins (`bunfig.toml`), `minimumReleaseAge = "3d"`, isolated linker                                                              | on; no CI yet                             |
| `cargo test`, doctests                         | Regressions                | Vitest per package; `expectTypeOf` type tests checked by `tsrs`                                                                                  | partial: `ui`, `tooling`, `oxlint-config` |
| Sound types, ownership                         | Aliasing and variance bugs | Not achievable (§7)                                                                                                                              | gap                                       |

## 1. tsconfig (`packages/typescript-config/base.json`)

| Flag                          | Rust analogue                   | Catches                                                                                                                     |
| ----------------------------- | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `strict`                      | Baseline                        | `noImplicitAny`, `strictNullChecks`, `strictFunctionTypes`, `useUnknownInCatchVariables`, …                                 |
| `noUncheckedIndexedAccess`    | `slice.get(i)` returns `Option` | `arr[i]` and `record[k]` become `T \| undefined`                                                                            |
| `exactOptionalPropertyTypes`  | `Option<T>` field vs. absent    | `x?: T` stops accepting an explicit `undefined`                                                                             |
| `noImplicitReturns`           | Every path returns `T`          | Missing `return` on some paths                                                                                              |
| `noFallthroughCasesInSwitch`  | `match` arms don't fall through | Non-empty `case` without `break`/`return`                                                                                   |
| `noImplicitOverride`          | Explicit trait impls            | Accidental overrides                                                                                                        |
| `allowUnreachableCode: false` | `unreachable_code`              | Dead code is an error, not a suggestion                                                                                     |
| `allowUnusedLabels: false`    | `unused_labels`                 | Stray labels                                                                                                                |
| `verbatimModuleSyntax`        | Explicit `use`                  | Forces `import type`                                                                                                        |
| `erasableSyntaxOnly`          | n/a                             | Bans `enum`, runtime `namespace`, parameter properties ([ref](https://www.typescriptlang.org/tsconfig/#erasableSyntaxOnly)) |
| `noErrorTruncation`           | Full rustc type display         | Agents see whole types in errors                                                                                            |

- **`isolatedDeclarations`** is on in `react-library.json` (`packages/ui`): exported signatures must be written out, like Rust `fn` items. The Next apps don't emit declarations, so `nextjs.json` doesn't set it.
- **`skipLibCheck: false`** is set in `react-library.json`, so dependency `.d.ts` files are type-checked for libraries. The Next apps keep `skipLibCheck: true` (from `base.json`), because Next 16.3.8's own `.d.ts` files have 2 errors (`TS2304`) under it.
- **Skipped on purpose:**
  - `noPropertyAccessFromIndexSignature`: every CSS-module access (`styles.page`) fails, and `noUncheckedIndexedAccess` already types it `string | undefined`.
  - `noUnusedLocals`/`noUnusedParameters`: these duplicate `eslint/no-unused-vars`.
- **Removed in TS 7** ([announcement](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/)): `esModuleInterop: false`, `allowSyntheticDefaultImports: false`, `alwaysStrict: false` (`TS5108`), and `baseUrl` (`TS5102`). `strict` defaults to `true`.

## 2. Oxlint (`@repo/oxlint-config`)

Rules live in `packages/oxlint-config/src/presets/` (`base.ts` → `react-library.ts` → `nextjs.ts`, exported via `@repo/oxlint-config/{base,react-library,nextjs}`); each workspace's `oxlint.config.ts` extends one preset object (layout and inheritance rules in [packages/oxlint-config/AGENTS.md](../../packages/oxlint-config/AGENTS.md)). In `base.ts`, `correctness`/`suspicious` are `error` and `perf`/`pedantic` are `warn` (an error under `denyWarnings`), and rule groups are named `satisfies DummyRuleMap` objects so the config stays self-descriptive without comments. The `restriction` category is **cherry-picked**, as Clippy advises: "It is **not** recommended to enable the whole group" ([Clippy lints](https://doc.rust-lang.org/clippy/lints.html)). Enabling all of `restriction` here gives 62 errors, many self-contradictory for Next.js (`import/no-default-export` against `page.tsx`).

Rules added beyond the categories:

- **`any` holes:** `typescript/no-explicit-any`, and `eslint/no-restricted-properties` banning `JSON.parse` (decode through a schema). The `no-unsafe-*` family comes from `pedantic`.
- **Escape hatches**, the `unsafe` equivalent:
  - `no-non-null-assertion` bans `!`.
  - `consistent-type-assertions` with `assertionStyle: "never"` bans `as`. `as const` is still allowed.
  - `ban-ts-comment` allows `@ts-expect-error` only with a description, and bans `@ts-ignore`/`@ts-nocheck`.
  - `unicorn/no-abusive-eslint-disable` requires a disable to name its rule.
  - **`//#lint:suppressions`** (`packages/tooling/src/lint-suppressions/check.ts`) covers what no rule can. Every `oxlint-disable*`/`eslint-disable*` comment must name its rules and give a `-- reason` of 10+ characters, like `clippy::allow_attributes_without_reason`. **Locked** rules can't be disabled by comment or set to `"off"`/`"allow"`/`0` in any `oxlint.config.ts`, `.oxlintrc.json`, or preset, like `#![forbid]`: `no-explicit-any`, `no-non-null-assertion`, `consistent-type-assertions`, `ban-ts-comment`, `no-abusive-eslint-disable`, `no-comments`, `no-unsafe-*`, `switch-exhaustiveness-check`, `set-state-in-effect`, `no-deriving-state-in-effects`, `exhaustive-deps`, `exhaustive-effect-dependencies`. The list lives in the script.
- **Code comments (`repo/no-comments`):** custom Oxlint JS plugin in `packages/oxlint-config/src/plugins/repo/` (locked in `LOCKED_RULES`). Rejects non-directive comments across all JS/TS files (including tests, `oxlint.config.ts`, `oxfmt.config.ts`, and `packages/oxlint-config/src/presets/*.ts`) so code stays self-descriptive as the single source of truth. Allows only audited tool directives (`oxlint-disable*`/`eslint-disable*`, prose-free `oxlint-enable`/`eslint-enable`, `@ts-expect-error`, strict triple-slash `<reference ... />`, shebangs, and single-tag `/** @type { ... } */` in `.js`/`.mjs`/`.cjs` files such as `next.config.js`).
- **Exhaustiveness:** `switch-exhaustiveness-check` with `allowDefaultCaseForExhaustiveSwitch: false`, `considerDefaultExhaustiveForUnions: false` and `requireDefaultForNonUnion: true`. A `default` cannot hide a missing union member, which is stricter than Rust's `_ =>`.
- **Conditions:** `no-unnecessary-condition` (a `nursery` rule, so re-check on oxlint upgrades) and `use-unknown-in-catch-callback-variable`.
- **Signatures and modules:** `explicit-module-boundary-types`, `consistent-type-imports`, `import/consistent-type-specifier-style` (`prefer-top-level`), `import/no-cycle`.
- **Mutability:** `prefer-const`, `no-var`, `no-param-reassign` with `props: true`, and `prefer-readonly`.
- **Numbers:** `no-implicit-coercion` (no `+str`, `!!x`), `unicorn/prefer-number-properties` (`Number.isNaN`, `Number.parseInt`), `prefer-reduce-type-parameter`. `radix` and `no-loss-of-precision` come from the categories.
- **Must-use:** `no-floating-promises` with `checkThenables: true` also flags dropped `PromiseLike` values, not only `Promise`s.
- **Structure & hygiene (native `restriction` cherry-picks):** `oxc/bad-bitwise-operator`, `oxc/no-barrel-file`, `eslint/complexity` (`max: 20`), `eslint/curly`, `eslint/no-console`, `eslint/no-empty`, `eslint/no-empty-function`, `eslint/no-alert`, `eslint/no-regex-spaces`, `eslint/no-useless-assignment`, `eslint/prefer-object-has-own`, `promise/no-return-in-finally`, `typescript/no-empty-object-type`, `typescript/no-import-type-side-effects`, `typescript/no-require-imports`, `unicorn/prefer-node-protocol`, `unicorn/prefer-structured-clone`, `unicorn/no-document-cookie`, `unicorn/no-process-exit`.
- **Anti-slop quality plugin (`@nkzw/oxlint-config/quality/index.js`):** loads only the maintained `quality/*` JS plugin (upstream home of `dmmulroy/anti-slop` used by `@cloudflare/oxlint-config`, without adopting `@cloudflare`/`@nkzw`'s preset overrides that relax test-file type safety or disable Oxlint categories). Enables the 8 non-overlapping rules Cloudflare keeps on: `quality/no-array-filter-map`, `quality/no-reduce-accumulator-copy`, `quality/no-conditional-empty-object-spread`, `quality/no-unknown-returns`, `quality/no-unknown-type-aliases`, `quality/no-unsafe-dictionary-type`, `quality/no-reflect-apply`, `quality/no-reflect-get`. (`no-chained-type-assertions` and `no-widen-then-assert` are already superseded by `assertionStyle: "never"`; `no-known-value-widening` and `no-object-parameters` stay off matching Cloudflare.)
- **Tests:** the `vitest` plugin is in `base.ts`.
- **Variance:** `method-signature-style: property`. `strictFunctionTypes` "only applies to functions written in _function_ syntax" ([TSConfig](https://www.typescriptlang.org/tsconfig/#strictFunctionTypes)).
- **Presets:** `react-library.ts` adds the `react` and `jsx-a11y` plugins, `react/button-has-type`, `react/no-danger`, `react/no-multi-comp`, `react/no-unknown-property`, `react/only-export-components` (`allowCompoundComponents: true`), `react/no-clone-element`, `react/no-react-children`, `react/require-render-return`, `react/unsupported-syntax`, and all 9 `eslint-plugin-react-you-might-not-need-an-effect` rules via `jsPlugins`, backed by locked native React Compiler Effect rules (`set-state-in-effect`, `no-deriving-state-in-effects`, `exhaustive-deps`, `exhaustive-effect-dependencies`). Per-app `useEffect` bans (`eslint/no-restricted-imports`) can be added in an app's own `oxlint.config.ts` once shared UI primitives exist. `nextjs.ts` adds `nextjs` and allowlists Next.js route exports (`metadata`, `generateMetadata`, `viewport`, `dynamic`, `revalidate`, etc.) in `react/only-export-components`.

Not available in oxlint 1.97: `no-restricted-syntax`, and type-aware JS plugins. AST-only JS plugins work natively on Node 26 (`packages/oxlint-config/src/plugins/repo/`, and future `ddd/` syntactic rules), while Oxc's [JS plugins docs](https://oxc.rs/docs/guide/usage/linter/js-plugins.html) still list type-aware rules as unsupported, so `eslint-plugin-neverthrow` and similar can't run.

## 3. Errors as values

**Current state:** no library. Return discriminated unions such as `{ readonly ok: true; value: T } | { readonly ok: false; error: E }` and handle them with an exhaustive `switch` (§4). Gaps: no must-use for plain values, no typed dependencies, no schema library at boundaries.

### Effect v4: evaluated 2026-12-14, not adopted

[Effect](https://effect.website) was evaluated against neverthrow and hand-rolled unions, and briefly wired in, then removed to keep the stack small for now. Everything needed to adopt it is below.

**Why Effect would be the pick** (probed in a scratch copy of this repo):

- **Only Effect has a working `#[must_use]`.** `@effect/tsgo`'s `effecttsgo/floating-effect` oxlint rule failed `pnpm check` on a dropped Effect, sync or async. No installed rule flags a dropped sync `Result` from neverthrow or a hand-rolled union. neverthrow's must-use ESLint plugin can't run under oxlint.
- **It types more than errors.** Dependencies sit in the `R` channel, so a missing service is a compile error (`Type 'UserRepo' is not assignable to type 'never'`). Schema, brands, resources, concurrency and exhaustive `Match` come in the same package.
- **It fits the strict config.** Idiomatic code needed 0 suppressions, at the cost of one override (`max-classes-per-file`), one naming convention (`XSchema`), and no `isolatedDeclarations` in Effect packages.
- **neverthrow is effectively unmaintained.** 8.2.0 (2025-02-21) is the last release; only README commits since.
- **A hand-rolled `Result` plus a schema library** stays the better choice while most code is client UI or thin CRUD, or if the tool lockstep below is too costly.

**Costs:**

- **Tool lockstep.** `@effect/tsgo` supports specific `tsrs` and `oxlint` versions. 0.77.1 supports tsrs rc.1/rc.3 and oxlint 1.96/1.97, which is why `tsrs` is pinned at rc.3 rather than rc.4. 0.78.0 was rejected by pnpm's `minimumReleaseAge`. An unsupported version makes `effect-tsgo oxlint` exit before linting.
- **API churn.** v4 went GA on 2026-10-01 and renamed much of v3. Agents trained on v3 will write `Context.Tag`, `catchAll` and `Either`; the `outdated-api` rule turns these into fix-it errors ("Renamed to catch"), so the cost is extra fix loops, not silent bugs.
- **Concept load.** About 10 core concepts, against about 5 for neverthrow.
- **Editor.** Plain `oxlint` rejects a config with the `effecttsgo` plugin, so the Oxc extension needs a wrapper (`oxc.path.oxlint` → a script running `effect-tsgo oxlint "$@"`; verified to answer LSP `initialize`).

**Rust mapping:**

| Rust                        | Effect 4                                                             | Still weaker than Rust                                                            |
| --------------------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `Result<T, E>`              | `Effect<A, E, R>`; pure `Result.Result<A, E>` (v4 replaces `Either`) | A `throw` still escapes; Effect records it as a defect (`die`), not a typed error |
| `?`                         | `yield*` in `Effect.gen`/`Effect.fn`                                 | A missing `*` type-checks; only `missing-star-in-yield-effect-gen` catches it     |
| `#[must_use]`               | `floating-effect`                                                    | Covers `Effect` values, not `Result`/`Option` values                              |
| `enum` + exhaustive `match` | `Schema.TaggedError` + `Match.tagsExhaustive` / `Effect.catchTags`   | `catchTags` isn't exhaustive by itself; leftovers stay in `E`                     |
| Traits + DI                 | `Context.Service` + `Layer`, tracked in `R`                          | Services are keyed at runtime by string ID                                        |
| `serde`                     | `Schema.Class`, `Schema.decodeUnknownEffect`                         | Schemas are hand-written, not derived from types                                  |
| Newtype                     | `Schema.brand("UserId")`                                             | Brands are erased at runtime                                                      |
| `Drop`/RAII                 | `Scope`, `Effect.acquireRelease`, Layer finalizers                   | No borrow checker                                                                 |
| Structured concurrency      | Fibers, `Effect.all({ concurrency })`, interruption                  | Interruption reaches non-Effect code only via `AbortSignal`                       |

**`@effect/tsgo` checks** (preset `recommended`; `warn` becomes an error under `denyWarnings`): `floating-effect`, `missing-star-in-yield-effect-gen`, `run-effect-inside-effect`, `lazy-effect`, `any-unknown-in-error-context`, `schema-class-missing-brand` (structural error unions need the brand type argument), `strict-effect-provide` (provide only at the composition root), `outdated-api`, and `unstable-api-usage`/`experimental-api-usage`. Don't also add the `@effect/language-service` tsconfig plugin while `typeCheck` is on, or every diagnostic is reported twice.

**Next.js boundary** (no first-party integration; probed with `next build` and `next start`):

- Server code calls `*Edge` adapters built on one module-level `ManagedRuntime`. They return plain `{ ok, value } | { ok, error }` unions, because React can't serialize class instances across the server/client boundary ([React docs](https://react.dev/reference/rsc/use-server#serializable-parameters-and-return-values)). Defects reject and reach `error.tsx`, matching Next's "model expected errors as return values" guidance.
- `redirect()`/`notFound()` throw control-flow errors, so call them in Next code after the adapter returns.
- Bundle: about 10.5 kB gz minimal, 26 kB with Schema. Next 16.3 lists `effect` in its default `optimizePackageImports`, and in the probe no Effect code reached client chunks.
- Effect needs Node.js 22.19 or newer; the repo requires 26 or newer. `ManagedRuntime` disposal and HMR behaviour are untested.

**Adoption checklist:**

1. Root `devDependencies`: `"@effect/tsgo"` at a version whose README "Supported Package Versions" lists the pinned `tsrs` and `oxlint`. Add it to the lockstep set in [2026-12-14-toolchain-and-dependency-gotchas.md](../solutions/build-and-tooling/2026-12-14-toolchain-and-dependency-gotchas.md).
2. Scripts: `"lint": "effect-tsgo oxlint ."`, `"lint:fix": "effect-tsgo oxlint --fix ."`. Use `effect-tsgo oxlint` in `lint:file` too. Avoid `effect-tsgo patch` under pnpm, because it rewrites `node_modules`.
3. Oxlint config:
   - in `packages/oxlint-config/src/presets/base.ts` (or a dedicated `domain.ts` preset), import/extend `@effect/tsgo`'s recommended preset and add `"effecttsgo"` to `plugins` (plugins are unioned through `extends`, so inheriting presets pick it up)
   - turn `eslint/max-classes-per-file` off in the Effect workspace's own `oxlint.config.ts` (or in an override, for a folder inside an app)
   - consider `effecttsgo/global-json`, `process-env` and `try-catch-in-effect-gen` (names verified, not run).
4. Choose **one** home for Effect code:
   - a package such as `packages/domain` (tagged `internal`, `exports` only the edge adapters), shared by both apps; or
   - `apps/<app>/server/**`, if only one app needs it.

   Effect code must not use `isolatedDeclarations`: class factories give `TS9021`, which no annotation fixes. A package extends `base.json` with `"rewriteRelativeImportExtensions": true` and `"lib": ["es2022"]`. `nextjs.json` then needs `"allowImportingTsExtensions": true` for `next build` to type-check `.ts` imports from it.

5. Make the home enforced, not just written down:
   - `eslint/no-restricted-imports` banning `effect` outside that folder.
   - `import "server-only"` in the edge-adapter file, with `server-only` allowed in `import/no-unassigned-import`.
   - The editor wrapper (see Costs).
6. Add `AGENTS.md` rules:
   - read the installed `effect/AGENTS.md` and `ai-docs/` first (they tell agents to prefer them over outside docs; there's no official llms.txt or MCP server);
   - v4 APIs only;
   - every effectful function uses `Effect.fn` and `yield*`;
   - errors are branded `Schema.TaggedError` classes;
   - outside data goes through `Schema.decodeUnknownEffect`;
   - name schema values `XSchema`, and name repository methods `findById` rather than `find` (`unicorn/no-array-callback-reference`);
   - `Layer`s are provided only in `runtime.ts`;
   - Next code calls `*Edge` adapters;
   - no Effect in `"use client"` files.
7. Verify that a dropped `Effect.log(...)` fails `pnpm check`, then run `pnpm build`.

**Reference module** (passed tsrs, the Effect-patched oxlint with 0 suppressions, oxfmt and `next build`):

```ts
// errors.ts
import { Schema } from "effect";

export class UserNotFound extends Schema.TaggedError<
  UserNotFound,
  { readonly brand: unique symbol }
>()("UserNotFound", { id: Schema.String }) {}

export class InvalidInput extends Schema.TaggedError<
  InvalidInput,
  { readonly brand: unique symbol }
>()("InvalidInput", { message: Schema.String }) {}

export type UserError = UserNotFound | InvalidInput;
```

```ts
// model.ts
import { Schema } from "effect";

/** Newtype: only values decoded through `UserIdSchema` are `UserId`. */
export const UserIdSchema = Schema.NonEmptyString.pipe(Schema.brand("UserId"));
export type UserId = typeof UserIdSchema.Type;

/** Boundary type: decode `unknown` into `User` (serde `Deserialize`). */
export class User extends Schema.Class<User, { readonly brand: unique symbol }>("User")({
  id: UserIdSchema,
  name: Schema.NonEmptyString,
  age: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 150 })),
}) {}
```

```ts
// repo.ts
import { Context, Effect, Layer } from "effect";

import { UserNotFound } from "./errors.ts";
import { User, type UserId } from "./model.ts";

/** Port (Rust: trait). Implementations are provided as Layers at the edge. */
export class UserRepo extends Context.Service<
  UserRepo,
  { readonly findById: (id: UserId) => Effect.Effect<User, UserNotFound> }
>()("domain/user/UserRepo") {
  static readonly inMemory = Layer.succeed(
    UserRepo,
    UserRepo.of({
      findById: (id) =>
        id === "u1"
          ? Effect.succeed(new User({ id, name: "Ada", age: 36 }))
          : Effect.fail(new UserNotFound({ id })),
    }),
  );
}
```

```ts
// greet.ts
import { Effect, Match, Schema } from "effect";

import { InvalidInput, type UserError } from "./errors.ts";
import { UserIdSchema } from "./model.ts";
import { UserRepo } from "./repo.ts";

/** `fn greet(raw) -> Result<String, UserError>` with `?` = `yield*`. */
export const greet = Effect.fn("greet")(function* (raw: unknown) {
  const id = yield* Schema.decodeUnknownEffect(UserIdSchema)(raw).pipe(
    Effect.mapError((e) => new InvalidInput({ message: e.message })),
  );
  const repo = yield* UserRepo;
  const user = yield* repo.findById(id);
  return `hello ${user.name}`;
});

/** Exhaustive `match` over the error enum. Adding a variant breaks the build here. */
export const describeError = Match.type<UserError>().pipe(
  Match.tagsExhaustive({
    UserNotFound: (e) => `no user ${e.id}`,
    InvalidInput: (e) => `bad input: ${e.message}`,
  }),
);
```

```ts
// runtime.ts: the only file the outside world imports
import { Effect, ManagedRuntime } from "effect";

import { describeError, greet } from "./greet.ts";
import { UserRepo } from "./repo.ts";

/** Plain, RSC-serializable result for non-Effect callers. */
export type GreetResult =
  | { readonly ok: true; readonly value: string }
  | { readonly ok: false; readonly error: string };

/** The single composition root: Layers are provided here only. */
export const runtime = ManagedRuntime.make(UserRepo.inMemory);

/** Edge adapter: typed failures become values; defects reject, like a Rust panic. */
export function greetEdge(raw: unknown): Promise<GreetResult> {
  return runtime.runPromise(
    greet(raw).pipe(
      Effect.match({
        onSuccess: (value): GreetResult => ({ ok: true, value }),
        onFailure: (e): GreetResult => ({ ok: false, error: describeError(e) }),
      }),
    ),
  );
}
```

## 4. Patterns that pass the config

These are not obvious from the rules, and each was probed:

- **Exhaustive `switch`.** A `return` in every arm is rejected whichever way you finish it:
  - with no trailing return, `consistent-return` fires;
  - with `return assertNever(x)` after the switch, `TS7027` fires (unreachable code);
  - with a `default`, `switch-exhaustiveness-check` fires.

  Assign in each arm and return once after the switch, or use a `satisfies Record<Kind, …>` lookup.

- **Brand without a cast.** `raw as UserId` trips both `consistent-type-assertions` and `no-unsafe-type-assertion`. Use a type predicate:

  ```ts
  declare const UserIdBrand: unique symbol;
  export type UserId = string & { readonly [UserIdBrand]: true };
  function isUserId(raw: string): raw is UserId {
    return raw.length > 0;
  }
  ```

- **Server actions** must be `async`. `return edge(x)` trips `require-await` and `return await edge(x)` trips `return-await`, so write `const r = await edge(x); return r;`.
- **Immutability literals:** `as const satisfies …` keeps literal types and checks the shape (`as const` is not flagged).

## 5. Module boundaries

- **Tags** (`turbo boundaries`, experimental; `node_modules/turbo/docs/reference/boundaries.mdx`):
  - `apps/*` are tagged `app`; `packages/*` are tagged `internal`.
  - Apps can't be imported by apps (`app.dependents.deny: ["app"]`), and internal packages can't import apps (`internal.dependencies.deny: ["app"]`). The rules apply transitively.
  - It also flags imports outside a package's directory and imports of undeclared dependencies.
- **Public surface (`pub`).** Code packages list their `exports` explicitly, with no `./*` wildcards.
- **No cycles:** `import/no-cycle` (`ignoreTypes` defaults to `true`).

## 6. Toolchain lockstep and supply chain

- **One pinned set:** `typescript`, `tsrs` and `oxlint` are pinned exactly and upgraded together. The procedure is in [2026-12-14-toolchain-and-dependency-gotchas.md](../solutions/build-and-tooling/2026-12-14-toolchain-and-dependency-gotchas.md).
  - `tsrs` ports one TypeScript version (`tsrs --version`). No tsrs release targets TS 7.0, hence TS 7.1.1-rc.
  - `tsrs` stays at rc.3 (same TypeScript commit as rc.4) so Effect can be adopted without changing tool versions (§3).
- **Release age.** `bunfig.toml` enforces `minimumReleaseAge = "3d"` (and `exact = true`, `auto = "disable"`, `linker = "isolated"`), rejecting packages published too recently. Prefer an older supported version over adding `minimumReleaseAgeExcludes`.
- Every tool (`typescript`, `tsrs`, `oxlint`, `oxfmt`, `turbo`, `vitest`, `knip`) is pinned exactly.

## 7. Gaps

**Not done yet:**

- **CI** (no remote yet): `bun install --frozen-lockfile && bun run check && bun run build`.
- **Errors-as-values library and a boundary schema library:** see §3. The Result-union convention isn't enforced by any rule.
- **Tests for the Next apps:** only `packages/ui` has tests. App tests need a component/route testing setup.

**What TypeScript can't replicate:**

| Hole                                                | Example that compiles                                                                                                                                                                 | Mitigation                                                                                                                                                                                                                                        |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Array covariance                                    | `const a: Animal[] = dogs; a.push(new Animal())`                                                                                                                                      | `readonly Dog[]` in signatures                                                                                                                                                                                                                    |
| `readonly` is shallow and not checked on assignment | `const rw: { n: number } = ro; rw.n = 2`                                                                                                                                              | Convention. TS ignores `readonly` in compatibility checks ([handbook](https://www.typescriptlang.org/docs/handbook/2/objects.html#readonly-properties)). `prefer-readonly-parameter-types` is off (noisy with React types)                        |
| `any` from libraries and `res.json()`               | `const x: { id: number } = await res.json()`                                                                                                                                          | `no-unsafe-*` + schema decode                                                                                                                                                                                                                     |
| Erased types                                        | Network data is unchecked at runtime                                                                                                                                                  | Schema at every boundary                                                                                                                                                                                                                          |
| Must-use for plain values                           | A dropped `Result` value                                                                                                                                                              | `no-floating-promises` with `checkThenables` covers `Promise`/`PromiseLike`; review for plain values; Effect's `floating-effect` if adopted (§3)                                                                                                  |
| Thrown exceptions are untyped                       | Any call may throw                                                                                                                                                                    | Result unions; `only-throw-error`; `unknown` in `catch`                                                                                                                                                                                           |
| No ownership                                        | Shared mutable aliasing                                                                                                                                                               | Immutable data and the mutability rules                                                                                                                                                                                                           |
| Unsound by design                                   | "The places where TypeScript allows unsound behavior were carefully considered" ([TS docs](https://www.typescriptlang.org/docs/handbook/type-compatibility.html#a-note-on-soundness)) | Treat lint and tests as part of compilation                                                                                                                                                                                                       |
| Method-parameter bivariance                         | `interface H { handle(a: Animal): void }` accepts `(d: Dog) => …`                                                                                                                     | `method-signature-style: property` (on): `strictFunctionTypes` only checks function-syntax members                                                                                                                                                |
| Structural typing (no nominal types)                | `type UserId = string; type OrderId = string;` are interchangeable, as is any object of the same shape                                                                                | Branded types with a type-predicate constructor (§4), by convention. Rust newtypes are distinct by name                                                                                                                                           |
| One float `number`, no integers                     | `2 ** 53 + 1 === 2 ** 53`; `0.1 + 0.2 !== 0.3`; `Number("x")` is `NaN`; no overflow checks or `u32`/`i64`                                                                             | `bigint` where precision matters; `no-implicit-coercion` and `prefer-number-properties` (on); branded integer types with validating constructors; schema integer checks at boundaries. `restrict-plus-operands` (on) only stops `string + number` |
| Suppressions can't be forbidden                     | `// oxlint-disable-next-line typescript/no-explicit-any` silences any rule; the `-- reason` isn't checked                                                                             | `//#lint:suppressions` requires a rule and a `-- reason` and locks the type-safety rules, in comments and configs (§2). Still possible: disabling an unlocked rule with a reason, or editing the lock list itself                                 |
| Dependency typings aren't checked                   | `skipLibCheck: true`; a library's `.d.ts` can return `any` or the wrong type                                                                                                          | `skipLibCheck: false` for libraries (§1); `no-unsafe-*` flags `any` at the point of use; decode library output that matters. Rust compiles dependencies with the same sound compiler                                                              |
| Exhaustiveness is opt-in                            | `if (s.kind === "a") {…} else {…}` silently covers a newly added variant                                                                                                              | Branch on unions with `switch` (no `default`) or a `satisfies Record<Kind, …>` lookup (§4). Every Rust `match` is checked                                                                                                                         |
| Pre-release, split checkers                         | TS 7.1 RC, tsrs RC and a `nursery` rule; `tsrs` (lint and `pnpm typecheck`) and `tsc` (`next build`) are separate implementations that could disagree                                 | Pin them in lockstep (§6); run `pnpm build` in CI. Rust has one stable `rustc`                                                                                                                                                                    |

## Sources

- **Rust:** [Cargo `[lints]`](https://doc.rust-lang.org/cargo/reference/manifest.html#the-lints-section), [`[workspace.lints]`](https://doc.rust-lang.org/cargo/reference/workspaces.html#the-lints-table), [lint attributes and `must_use`](https://doc.rust-lang.org/reference/attributes/diagnostics.html), [rustc lint levels](https://doc.rust-lang.org/rustc/lints/levels.html), [Clippy lint groups](https://doc.rust-lang.org/clippy/lints.html), [the Book: `match`](https://doc.rust-lang.org/book/ch06-02-match.html#matches-are-exhaustive), [`?`](https://doc.rust-lang.org/book/ch09-02-recoverable-errors-with-result.html#the--operator-shortcut), [newtypes](https://doc.rust-lang.org/book/ch20-03-advanced-types.html), [`unsafe`](https://doc.rust-lang.org/book/ch20-01-unsafe-rust.html), [std: "Results must be used"](https://doc.rust-lang.org/std/result/index.html#results-must-be-used), [`cargo build --locked`](https://doc.rust-lang.org/cargo/commands/cargo-build.html#option-cargo-build---locked).
- **TypeScript:** [TSConfig reference](https://www.typescriptlang.org/tsconfig/), [TS 7.0 announcement](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/), [narrowing and exhaustiveness](https://www.typescriptlang.org/docs/handbook/2/narrowing.html#exhaustiveness-checking), installed `tsc --help --all`.
- **Oxc:** `pnpm exec oxlint --rules`, `node_modules/oxlint/configuration_schema.json`, [rule docs](https://oxc.rs/docs/guide/usage/linter/rules/typescript/no-explicit-any.html), [JS plugins](https://oxc.rs/docs/guide/usage/linter/js-plugins.html), `node_modules/tsrs/README.md`.
- **Effect:** `effect@4.2.1` package (`README.md`, `AGENTS.md`, `ai-docs/`), [Effect 4.0 release](https://effect.website/blog/releases/effect/40), [MIGRATION.md](https://github.com/Effect-TS/effect/blob/main/MIGRATION.md), [`@effect/tsgo`](https://github.com/Effect-TS/tsgo) (`docs/rules/*.md`, `oxlint-presets/`).
- **neverthrow:** [repo](https://github.com/supermacro/neverthrow), npm metadata.
- **Turborepo:** `node_modules/turbo/docs/reference/boundaries.mdx`, `package-configurations.mdx`.
- **Next.js and React:** installed `next/dist/docs` (error handling, `redirect`, `runtime`), `next/dist/server/config.js` (`optimizePackageImports`), [React `use server`](https://react.dev/reference/rsc/use-server#serializable-parameters-and-return-values).
- **pnpm:** [settings](https://pnpm.io/settings), [`install --frozen-lockfile`](https://pnpm.io/cli/install#--frozen-lockfile).
