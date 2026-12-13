# Turborepo root: Bun workspaces, transit task, root scripts, hook and CI

The monorepo root of a TypeScript project: Bun workspaces under `apps/*` and
`packages/*`, Turborepo running each workspace's `typecheck`, `test`, `build`
and `dev`, the root scripts everything else calls, the pre-commit hook and
CI. It is the root unless a layer needs another (the Rust layers need moon).

## Layout

```text
package.json               workspaces ["apps/*", "packages/*"]; scripts prepare, setup, dev, build, check, typecheck, test, worktree; devDependency turbo
turbo.json                 task graph: transit, typecheck, test, build, setup, dev; globalDependencies tsconfig.base.json
.githooks/pre-commit       staged-file lint, then `typecheck` and `test`
.github/workflows/ci.yml   job `check`: install --frozen-lockfile, `bun run check`
.gitignore                 gains `.turbo/` (cache)
```

Anchors `ci-setup` (steps before the install) and `ci-jobs` (more jobs) in
`ci.yml` are where other layers extend CI.

## Commands

| Command | What it does |
|---|---|
| `bun run check` | `lint`, then `typecheck`, then `test`: the gate CI and the hook use. |
| `bun run typecheck` | `turbo run typecheck` (errors only), then root `tsc`. |
| `bun run test` | `turbo run test` (errors only), then `bun test ./test` (conformance). |
| `bun run build` / `dev` | `turbo run build` / `dev`. |
| `bun run setup` | `bun install`, then `turbo run setup`: each workspace's one-time preparation (a local deployment, a browser), uncached. Safe to rerun. |

Other layers replace or add scripts by merging into `package.json`: a layer's
`check` replaces this one and must still end with the root `tsc` and
`bun test ./test`. Use `turbo run <task> --filter=<package>` for one workspace.

## Rules

- The hook is installed by `bun install` (`prepare` sets `core.hooksPath`);
  `--no-verify` skips what CI will fail anyway. It runs `typecheck` and `test`
  through the task cache, so unchanged workspaces cost nothing.
- CI has one `check` job that runs the same `bun run check` as a developer,
  once per change: on pull requests and on pushes to `main`. A push to a
  branch with an open pull request would otherwise run it twice. Other
  layers add toolchain steps at `ci-setup` and jobs at `ci-jobs`; do not fork
  the job into a second pipeline that drifts from `check`.
- A workspace opts into a task by defining a script of that name; Turborepo
  skips workspaces without one. Do not call `tsc` or `bun test` for workspaces
  from the root: the task graph caches by inputs, so an unchanged workspace is
  not rechecked.
- `typecheck` and `test` depend on `transit`, never on `^typecheck` or
  `^test`. See the next section.
- Task options that every workspace shares go in `turbo.json`; one workspace's
  deviation goes there too as `<package>#<task>`, which replaces the generic
  entry entirely (repeat `transit` and anything else it needs).
- Cached tasks list `outputs`; `[]` means cache the result only. Anything a
  task reads outside its package must be an `inputs` entry or its change does
  not invalidate the cache.
- Every workspace's `typecheck` and `test` run from its own `package.json`;
  workspace dependencies use `"workspace:*"`; versions are exact.
- Layers deep-merge `turbo.json` (objects by key, arrays append), so it holds
  no comments, which a layer's merge would lose: the reasons are here.

## The transit trick

```mermaid
flowchart LR
  A["web#typecheck"] --> At["web#transit"]
  At -->|"^transit"| Bt["contract#transit"]
  B["contract#typecheck"] --> Bt
```

`transit` is a task no workspace defines a script for, so it runs nothing. It
depends on `^transit`, which gives Turborepo the workspace dependency graph as
task edges. `typecheck` depends on `transit`: it waits for nothing real, but
its cache key now includes the dependencies' source, because the transit
nodes sit between them. Effect: editing `packages/contract` re-runs the
typecheck and tests of every workspace that imports it, and only those, and
independent workspaces still run in parallel. `^typecheck` would instead make
each workspace wait for its dependencies' typecheck to finish, which
serialises the graph.

## The example

`bun run check` on a fresh project: `lint` (typescript), then `typecheck`
(each workspace's `tsc` through Turborepo, then the root `tsc` over `test/`
and `scripts/`), then `test` (each workspace's `bun test`, then the
conformance tests). Run `bun run typecheck` twice: the second run is served from the cache. Change a file in a package and rerun: that package and
its dependants run; the rest hit.

## Mistakes to avoid

- Depending on `^typecheck` or `^test`: serial graph, see above.
- A task that reads a file outside its workspace (a root Cargo.toml, a shared
  config) without listing it in `inputs` or `globalDependencies`: stale cache
  hits. `tsconfig.base.json` is already global.
- A layer's `<package>#<task>` entry missing `transit` in `dependsOn`: that
  task stops seeing dependency changes.
- Adding a workspace outside `apps/*` and `packages/*`: it is not installed or
  scanned; extend `workspaces` and the conformance policy together.
- Putting a comment in `turbo.json` or `package.json` for a merge to eat.
- Environment the task needs but turbo does not pass (`TMPDIR`, toolchain
  homes): add to `globalPassThroughEnv`, not to a script.

## Remove

Delete `turbo.json`, `.turbo/` and the `.turbo/` line in `.gitignore`; remove
`turbo` from devDependencies and `workspaces`, `setup`, `dev`, `build`, `check`,
`typecheck`, `test` from `package.json` scripts, or replace them with plain
`bun run --filter '*'` equivalents. Other layers' `turbo.merge.json` entries
become dead, so remove those layers or their `turbo.json` parts too. The hook
and CI call `check`, `typecheck` and `test`; keep scripts of those names.
