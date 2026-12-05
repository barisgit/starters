# AGENTS.md

<!-- include: agents.md -->

## Authority

`AGENTS.md` > `docs/decisions.md` (why) > code comments. Use the words in
[CONTEXT.md](CONTEXT.md) in code, UI copy and docs; add a new concept there
when it appears. Settled decisions are not re-litigated without new evidence;
record new ones in `docs/decisions.md` in the same change.

## Quality gates

- `bun run check` is the full suite and what CI runs. The pre-commit hook
  (installed by `bun install`) lints staged files and runs typecheck and unit
  tests. Run `bun run check` before calling work done and report what ran.
- Strict TypeScript everywhere: no `any`, non-null assertions, `@ts-ignore` or
  unchecked casts. Validate every boundary (env, requests, files) with a
  schema.
- Biome limits: 600 lines per file (1000 for tests), 80 lines per function,
  cognitive complexity 15, 4 parameters. Split by responsibility instead of
  raising a limit; a suppression needs a rule-specific reason. Loosening a
  limit needs a reason recorded in `docs/decisions.md`, never to make a check
  pass.
- Pinned exact versions (`bun.lock` is committed). Bun's version is
  `packageManager` in package.json; CI reads it from there.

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
