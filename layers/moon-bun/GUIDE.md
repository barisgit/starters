# Bun under moon: workspaces in apps/ and packages/, their scripts as tasks

A moon project with TypeScript keeps one gate: Bun workspaces in `apps/*`
and `packages/*` are moon projects, their `package.json` scripts are moon
tasks, and every project's `check` runs the ones it has. `moon run :check`
covers the Rust and the TypeScript; there is no second runner.

## Layout

```text
package.json             workspaces ["apps/*", "packages/*"]
moon.yml                 gains the root's lint (Biome), typecheck (tsc over test/ and scripts/) and conformance (bun test ./test)
.moon/workspace.yml      projects: the root, and apps/* and packages/* by directory name; the hook adds :lint and :typecheck
.moon/toolchains.yml     gains javascript (bun, scripts as tasks) and bun
.moon/tasks/bun.yml      every Bun project's check, the root's too: its lint, typecheck, conformance, test and build
.moon/tasks/workspaces.yml  packages/ and tsconfig.base.json as inputs of every workspace task
.prototools              gains bun, the version package.json `packageManager` names
```

## Commands

| Command | What it does |
|---|---|
| `moon run :check` | The Rust gate and, per Bun project, the scripts above it has. |
| `moon run <project>:<script>` | One script, as a cached task (`moon run ui:typecheck`). |
| `bun run fix` | Biome's formatting and safe fixes (`moon run :fix` formats the Rust). |

## Rules

- A workspace opts into the gate by naming a script `lint`, `typecheck`,
  `conformance`, `test` or `build`; `.moon/tasks/bun.yml` lists them as optional
  dependencies of its `check`. Give a workspace a `test` script only with a
  test: `bun test` fails when it finds none.
- A task's cache key is its inputs: an inferred script reads its own
  workspace, and `implicitInputs` adds `packages/` and `tsconfig.base.json`,
  so a change in `packages/ui` reruns its users. A
  task that reads a file outside its workspace declares it in that
  workspace's `moon.yml` (rust-service's `packages/openapi/moon.yml` does for openapi.json).
  Root tasks have no default inputs; the root's TypeScript tasks list theirs.
- moon runs `bun install` before a Bun task (`bun ci` under CI), so the
  lockfile is the one the check installs from. Commit `bun.lock`.
- The hook is moon's (`vcs.hooks`): no `prepare` script may set
  `core.hooksPath`, or it silently replaces moon's hook.
- A root task that depends on a workspace's task names it as
  `<directory>:<script>`; a dependency on a target that does not exist breaks
  every moon command, so add it with the workspace.

## The example

`moon run :check` in a project with the UI kit: the root's cargo tasks, its
`lint`, `typecheck` (tsc over `test/` and `scripts/`) and `conformance`, then
`ui:typecheck`. A second run with nothing changed is served from moon's cache.

## Mistakes to avoid

- A root `package.json` script named like a `moon.yml` task (`test`, `fix`,
  `lint`): the moon.yml task wins. The root's TypeScript tasks live in
  `moon.yml`; its conformance tests are `conformance`, since `test` is
  cargo's.
- A workspace outside `apps/*` and `packages/*`: neither installed nor a
  project; extend `workspaces` and the globs together.
- Calling `bun run` for a workspace from a root task: moon's cache and
  affected detection skip it.

## Remove

Remove the TypeScript layers first; then delete `.moon/tasks/bun.yml`, the
`javascript` and `bun` entries in `.moon/toolchains.yml`, the `bun` line in
`.prototools`, `workspaces` in `package.json`, the root's `lint`,
`typecheck` and `conformance` in `moon.yml`, and the globs and the `:lint
:typecheck` hook targets in `.moon/workspace.yml`.
