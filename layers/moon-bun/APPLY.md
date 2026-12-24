# Apply moon-bun by hand

A part: `starters add` applies it with the layer that requires it. Run from
the root of a moon project that has the typescript part.

1. Merge `layers/moon-bun/files/package.merge.json` into `package.json`
   (`workspaces`).
2. Copy `.moon/tasks/bun.yml` and `.moon/tasks/workspaces.yml`. In `.moon/workspace.yml`, make `projects`
   `globs: ['apps/*', 'packages/*']` with `sources: { root: '.' }`, and add
   `:lint :typecheck` to the pre-commit `moon run`.
3. Apply the inserts in `layer.json`: `javascript` and `bun` in
   `.moon/toolchains.yml`, `bun` in `.prototools`, the root's `lint`,
   `typecheck` and `conformance` tasks in `moon.yml`, the `bun run fix` row
   in `README.md`.
4. Remove any `prepare` script that sets `core.hooksPath`.
5. `proto install`, `moon run :check` twice (the second is cached).
