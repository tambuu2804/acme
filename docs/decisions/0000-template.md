---
status: active # active | superseded | deprecated
verified_at: 2026-12-15 # YYYY-MM-DD last confirmed against live code
paths: # repo-relative globs coupling this decision to code (omit if repo-wide)
  - "path/to/affected/**"
# superseded_by: ./NNNN-replacement.md  # required when status is superseded
---

# NNNN: Short Decision Title

## Context

What problem or trade-off forced this decision?

## Decision

What was chosen, and where is it enforced or implemented?

## Rationale & retirement trigger

Why this choice fits `acme` today, and what concrete change (tooling, scale, or model capability) would justify revisiting or retiring it.

## Alternatives rejected

- **Alternative A:** Why it was not chosen.

## Code references

- Cite concrete repo-relative files or symbols so future readers can verify against live code.
