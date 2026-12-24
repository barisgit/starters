# Baseline: AGENTS.md, OpenSpec, project docs, worktrees

What every project has whatever its stack: the agent rules, the behaviour
specs, the glossary, the README and `.gitignore` other layers extend, and
isolated checkouts. The root layer (turbo or moon) brings the gate, the
pre-commit hook and CI; the stack's rules come with the layers that use it
(`typescript`, `moon`).

## Layout

```text
AGENTS.md                  agent and contributor rules; the layer list
CLAUDE.md                  points Claude Code at AGENTS.md
CONTEXT.md                 the project's words
README.md                  what the project is, how to run it, the checks table
openspec/                  behaviour specs and changes (spec-driven)
reference.json             external references worth reading
scripts/worktree-new.sh    isolated checkout in .worktrees/
.gitignore                 env files, worktrees, references
.starters.json             the project's name and layers, for `starters add` in the generator
```

Anchors are the places other layers insert text: `starters:layers`,
`check`, `rules` and `structure` in AGENTS.md, `readme` and `checks` in
README.md, `context` in CONTEXT.md and `gitignore` in `.gitignore`. Keep
them.

## Rules

- AGENTS.md states rules every agent must follow; a layer's guide says how
  its part works. A rule for one part goes in that part's guide, not here.
- Behaviour that users or other systems rely on is specified in
  `openspec/specs/`; change it through an OpenSpec change, so the spec and
  the code move together.
- A new concept gets its word in CONTEXT.md first, and code, UI copy and
  docs use that word.
- Worktrees live in `.worktrees/` (ignored); each runs its own setup and keeps
  its own local data, so two checkouts never share a database or a port.

## The example

`scripts/worktree-new.sh feature/x` fetches `origin/main`, creates
`.worktrees/feature-x` on a new branch from it (or checks out an existing
branch as is) and prints the next step: that checkout's setup from README.md.

## Mistakes to avoid

- Vendoring reference code instead of listing it in `reference.json`.
- Deleting a `starters:` anchor: `starters add` can then no longer insert
  there and reports the gap.
- Committing `.env` files or secrets.

## Remove

Baseline is required by every other layer and is not removed on its own.
