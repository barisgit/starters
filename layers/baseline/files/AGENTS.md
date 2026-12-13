# AGENTS.md

__PROJECT__ is built from layers: each provides one part of the stack with a
finished example feature. Read a layer's guide before working in its part.

Behaviour lives in `openspec/specs/<capability>/spec.md` (CLI:
`bunx @fission-ai/openspec@2.3.0`), cross-cutting structure in
`docs/architecture.md` once it exists, and terms in [CONTEXT.md](CONTEXT.md), whose words
code, UI copy and docs use.

## Layers

<!-- starters:layers -->

`starters:` comments are insertion points; keep them when refactoring.

## Quality gates

- `bun run check` is the full suite and what CI runs. TypeScript is configured
  once in `tsconfig.base.json`; packages add only targets, libs and types. The pre-commit hook (installed by `bun install`) lints staged
  files and runs typecheck and unit tests.
- No `any`, non-null assertions, `@ts-ignore` or unchecked casts. Validate
  every boundary (env, requests, files) with a schema.
- Biome limits: 600 lines per file (1000 for tests), 80 lines per function,
  cognitive complexity 15, 4 parameters (pass an object beyond that). Split
  by responsibility instead of raising a limit, and never loosen one to make
  a check pass; a suppression needs a rule-specific reason.
- Pin exact versions; `bun.lock` is committed.

## Structure rules

- Modules by feature or responsibility, never catch-all `utils/` or
  `helpers/` directories. Each module exposes a small interface and keeps its
  tests beside it.
- Closed sets (statuses, roles, kinds) live in one registry from which types,
  validators and labels derive; extend an entry instead of adding a parallel
  enum or switch.
- Each process has one composition root that builds config, clients and
  loggers and passes them in. No module-level singletons or hidden globals.
- Read environment variables only in the env module of each deployable.
- Workspace boundaries are checked by `test/conformance/`; a new workspace
  declares its allowed imports in `test/conformance/policy.ts` (or the
  `policy.json` it reads).

## Working

- `bun run worktree <branch>` creates an isolated checkout in `.worktrees/`.
- `reference.json` lists external references worth reading, each with a note
  on what to look at; clone one shallowly into `.reference/<name>` (ignored)
  when you need its source, and keep private ones in `reference.local.json`
  (ignored). Do not vendor reference material.
- Never commit secrets or `.env` files.
