---
status: active
verified_at: 2026-12-24
paths:
  - ".github/actions/setup-repo/action.yml"
  - ".github/queries/affected-targets.gql"
  - ".github/workflows/ci.yml"
  - ".github/workflows/docker-build-reusable.yml"
  - ".github/dependabot.yml"
  - "turbo.json"
  - "package.json"
  - "knip.json"
---

# 0003: GitHub Actions CI/CD with Turborepo

## Context

`acme` needs a GitHub Actions CI/CD foundation that matches its local `bun run check` gate, stays fast as the monorepo grows, hardens the software supply chain, and allows newly created frontends, backends, workers, and shared packages to join CI/CD without editing workflow files or root scripts.

Previously, `//#typecheck` and `//#lint` hardcoded workspace lists (`apps/web`, `apps/docs`, `packages/*`) in root [package.json](../../package.json) and [turbo.json](../../turbo.json), which blocked per-package caching and forced root-config edits whenever a workspace was added.

## Decision

1. **Single-job verification + GraphQL dynamic fan-out + single required check (`ci-gate`).**
   - [ci.yml](../../.github/workflows/ci.yml) runs on `pull_request`, `merge_group`, and `push` to `main`, with `permissions: {}` at workflow root and merge-queue-safe `concurrency` (cancelling superseded `pull_request` runs only).
   - `plan` performs a blobless full-history checkout (`filter: blob:none`, `fetch-depth: 0`), downloads the `SHA256SUMS`-verified standalone `turbo` binary matching `package.json`'s `devDependencies.turbo`, and runs `turbo query` against [affected-targets.gql](../../.github/queries/affected-targets.gql) without installing dependencies.
   - `verify` runs `bunx turbo run typegen`, repo-wide `quality`, and per-package `typecheck`, `test`, and `build` (with `--affected` on PRs) inside one runner so checkout and `bun ci` overhead is paid once.
   - `ci-gate` (`if: always()`) aggregates all upstream jobs into a single required status check compatible with skipped dynamic-matrix jobs and GitHub Merge Queues.
   - All third-party actions are pinned to 40-character commit SHAs and maintained weekly with a 3-day cooldown by [dependabot.yml](../../.github/dependabot.yml), matching [bunfig.toml](../../bunfig.toml)'s `minimumReleaseAge = "3d"`.
2. **Multi-layer caching with Vercel Remote Cache (OIDC) now and a reserved self-hosted swap point.**
   - [setup-repo/action.yml](../../.github/actions/setup-repo/action.yml) installs Node 26 and pinned Bun, caches `~/.bun/install/cache` via `actions/cache@v6`, runs `bun ci`, and authenticates **Vercel Remote Cache** via keyless GitHub OIDC (`vercel/setup-turborepo-remote-cache-action`, `vars.TURBO_TEAM`).
   - [turbo.json](../../turbo.json) stays provider-agnostic (no hardcoded `remoteCache.apiUrl`) so migrating later to a self-hosted `v8` Remote Cache (e.g. `ducktors/turborepo-remote-cache` on S3/R2/GCS) only requires swapping the single auth step in [setup-repo/action.yml](../../.github/actions/setup-repo/action.yml) and [docker-build-reusable.yml](../../.github/workflows/docker-build-reusable.yml) to export `TURBO_API`, `TURBO_TEAM`, and `TURBO_TOKEN`.
3. **Read-only Remote Cache on PRs (`main` and `merge_group` write only).**
   - `pull_request` runs pass `--cache=local:rw,remote:r` (and `TURBO_REMOTE_CACHE_READ_ONLY=true` for Docker builds) so PRs benefit from warm `main` artifacts without cache poisoning or WIP branch churn; `push` to `main` and `merge_group` run `remote:rw`.
   - Fork PRs skip OIDC Remote Cache authentication and degrade cleanly to local execution.
   - `futureFlags.longerSignatureKey: true` is armed in [turbo.json](../../turbo.json); once `TURBO_REMOTE_CACHE_SIGNATURE_KEY` (≥32 bytes) is provisioned in GitHub Secrets and developer environments, enable `"remoteCache": { "signature": true }`.
4. **Docker-first, deploy-target-agnostic delivery.**
   - Any deployable app (frontend, backend, or worker) opts into container CI/CD by adding `"deploy:docker"` to its workspace `turbo.json` `tags` and providing a `Dockerfile` using `turbo prune <app> --docker --production`.
   - [docker-build-reusable.yml](../../.github/workflows/docker-build-reusable.yml) verifies builds on PRs, caches Buildx layers per app (`type=gha,scope=<app>,mode=max`), passes `TURBO_TOKEN` via BuildKit secret mounts (never `ARG`), and on `main` pushes immutable SHA-tagged images to GHCR with Sigstore provenance (`actions/attest@v4`). Runtime deployment stays decoupled for a future reusable workflow once the hosting target is finalized.
5. **Per-package `typecheck`, auto-discovered `typegen`, and Turborepo 2.11 `futureFlags`.**
   - `typecheck` (`tsrs --noEmit`) is now a per-package script and Turborepo task (`"dependsOn": ["typegen", "^transit"]`) with `tsrs` declared in each workspace's `devDependencies` (required by `linker = "isolated"`). Root `package.json` retains `tsrs` solely for root `oxlint --type-aware`, with [knip.json](../../knip.json) ignoring that implicit root dependency.
   - Root `bun run check` executes `turbo run typegen && turbo run quality typecheck test`, removing all hardcoded `web#typegen`/`docs#typegen` references from [turbo.json](../../turbo.json).
   - Enabled `futureFlags` in [turbo.json](../../turbo.json): `affectedUsingTaskInputs`, `githubActionsRemoteBaseRefFallback`, `longerSignatureKey`, and `pruneIncludesGlobalFiles`.

## Rationale & retirement trigger

- **Why this fits `acme` today:** Minimizes workflow maintenance and runner overhead while preserving strict supply-chain hygiene, fast local+CI feedback, and clean escape hatches for both Remote Cache hosting and runtime deployment targets.
- **Retirement / revisit triggers:**
  - Enable `remote:rw` for trusted same-repo PRs only if multi-job PR fan-out (e.g. heavy PR Docker builds or sharded E2E) needs cross-runner sharing of PR-modified build outputs—keep fork PRs unauthenticated and require `remoteCache.signature: true`.
  - Split `verify` into parallel `quality` / `test` / `build` jobs only after single-runner wall-clock exceeds ~8–10 minutes on larger runners.
  - Switch Docker Buildx cache from `type=gha,scope=<app>` to `type=registry,ref=ghcr.io/<org>/<app>:buildcache,mode=max` once containerized services approach GitHub's 10 GB repository cache limit.
  - Swap Vercel Remote Cache for self-hosted `v8` storage (S3/R2/GCS) if data residency or custom retention policies require it.

## Alternatives rejected

- **Storing `.turbo/cache` in `actions/cache`:** Causes archive bloat, 10 GB LRU eviction thrashing, and no sharing across parallel jobs or local machines.
- **Static `TURBO_TOKEN` PATs:** Replaced by short-lived, cache-scoped GitHub OIDC tokens.
- **`turbo-ignore` or custom `git diff` path filters:** `turbo-ignore` is deprecated in Turborepo 2.11; `turbo query` evaluates the actual task graph and `inputs` globs.
- **Monolithic root `//#typecheck`:** Forced manual root edits per new workspace, ran packages sequentially, and invalidated all packages on any single-workspace change.
- **Splitting fast tasks (`lint`, `format`, `knip`) into separate jobs:** Runner provisioning and `bun ci` overhead exceeds execution time for sub-30s Rust/Node checks.

## Code references

- [ci.yml](../../.github/workflows/ci.yml) — main `plan` / `verify` / `docker-build` / `security-deps` / `ci-gate` pipeline.
- [docker-build-reusable.yml](../../.github/workflows/docker-build-reusable.yml) — reusable Buildx + secret-mount + `actions/attest@v4` workflow.
- [setup-repo/action.yml](../../.github/actions/setup-repo/action.yml) — shared Node/Bun/cache/`bun ci`/Remote Cache OIDC composite action.
- [affected-targets.gql](../../.github/queries/affected-targets.gql) — GraphQL query driving dynamic `deploy:docker` and `e2e` matrices.
- [dependabot.yml](../../.github/dependabot.yml) — weekly SHA-pinned GitHub Actions updates with 3-day cooldown.
- [turbo.json](../../turbo.json) and [package.json](../../package.json) — per-package `typecheck`, `typegen` ordering, and Turborepo 2.11 `futureFlags`.
