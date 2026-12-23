---
name: project-memory
description: >-
  Record durable architecture decisions in docs/decisions/ or non-obvious
  engineering gotchas, hidden cross-file couplings, and rejected spikes in
  docs/solutions/. Use after a cross-cutting decision or resolving real
  toolchain/runtime friction. Do not use for routine feature edits, facts
  already obvious from code/types, or personal machine preferences.
---

# Project Memory

## Completion criteria

- Prefer encoding enforceable invariants directly in `oxlint`, `tsconfig`, or
  tests over writing prose rules.
- Update an existing note (refreshing `verified_at`) if one already covers the
  topic; otherwise write one atomic file formatted with `oxfmt`.
- Use standard relative Markdown links only (no `[[wikilinks]]`), include
  minimal YAML frontmatter (`status`, `verified_at`, `paths` when code-coupled,
  `superseded_by` when replacing an older ADR), cite concrete repo files or
  symbols, and state **why** the decision/finding matters and what would retire
  it.
- `bun run check` passes.

## Placement

- `docs/decisions/NNNN-<slug>.md` — cross-cutting architectural, tooling, or
  dependency decisions (follow [0000-template.md](../../../docs/decisions/0000-template.md)).
  If replacing an older ADR, update the old file to `status: superseded` with
  `superseded_by:`.
- `docs/solutions/<category>/YYYY-MM-DD-<slug>.md` — non-obvious bug root
  causes, hidden cross-file couplings, toolchain quirks, or evaluated-but-rejected
  approaches. Categories: `build-and-tooling`, `architecture`, `testing`,
  `runtime-and-bugs`.
- `docs/GLOSSARY.md` — new canonical terms shared across workspaces.
