# Project Documentation & Memory

This directory is the git-committed, human-browsable source of truth for `acme`. Every document uses standard relative Markdown links (never Obsidian-only `[[wikilinks]]`) so it renders identically on GitHub, in editors, and in Obsidian.

Markdown files across the repo are restricted to an explicit allowlist enforced by `//#agent-memory:check`: root and workspace-root `README.md`/`AGENTS.md`, `docs/README.md`, `docs/GLOSSARY.md`, `docs/decisions/NNNN-<slug>.md`, `docs/solutions/<category>/YYYY-MM-DD-<slug>.md`, and `.agents/skills/<name>/SKILL.md`. Do not commit scratch plans, notes, or summaries.

## Map

- [GLOSSARY.md](GLOSSARY.md) — canonical repo and domain terminology.
- [decisions/](decisions/) — Architecture Decision Records (ADRs) with rationale and `paths:` code coupling. Start new ADRs from [0000-template.md](decisions/0000-template.md):
  - [0001-rust-grade-strictness.md](decisions/0001-rust-grade-strictness.md) — enforced compiler/linter strictness contract and Effect evaluation.
  - [0002-agent-agnostic-project-memory.md](decisions/0002-agent-agnostic-project-memory.md) — project memory architecture and 2026 primary-source evaluation.
  - [0003-ci-cd-github-actions-turborepo.md](decisions/0003-ci-cd-github-actions-turborepo.md) — GitHub Actions CI/CD architecture, multi-layer caching, Docker-first packaging, and zero-edit workspace onboarding.
- [solutions/](solutions/) — atomic notes for non-obvious bug root causes, cross-file couplings, toolchain quirks, and rejected spikes (`build-and-tooling/`, `architecture/`, `testing/`, `runtime-and-bugs/`).
- [packages/oxlint-config/AGENTS.md](../packages/oxlint-config/AGENTS.md) — co-located Oxlint preset and config inheritance rules.
- [packages/tooling/AGENTS.md](../packages/tooling/AGENTS.md) — conventions for executable repo-wide gates and CLIs in `@repo/tooling`.

## Agent setup notes (local, uncommitted)

- Canonical portable skills live in [.agents/skills/](../.agents/skills/) (`project-memory`, `memory-garden`).
- **Claude Code users:**
  - Claude Code 2.1.277+ reads root [AGENTS.md](../AGENTS.md) natively only when no `CLAUDE.md` or `CLAUDE.local.md` exists. If you add a personal `CLAUDE.local.md`, set `instructionFiles: "claude-md-and-agents-md"` in `~/.claude/settings.json`.
  - Until Claude Code natively discovers `.agents/skills/`, optionally symlink it locally and exclude it from Git: `mkdir -p .claude && ln -s ../.agents/skills .claude/skills` (add `.claude/` to `.git/info/exclude`).
- Integrity checks run on every commit via `bun run check` (`//#agent-memory:check`); run `bun run agent-memory:harvest` (or `bun run agent-memory:stale`) during gardening passes.
