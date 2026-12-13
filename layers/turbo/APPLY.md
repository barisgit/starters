# Apply turbo by hand

Run from the project root.

1. Copy `layers/turbo/files/turbo.json` if the project has none; otherwise
   merge its `tasks` (keep the project's own), `ui` and `globalDependencies`.
2. Merge `layers/turbo/files/package.merge.json` into `package.json`:
   - `workspaces`: add `apps/*` and `packages/*` if absent.
   - `scripts`: `prepare`, `setup`, `dev`, `build`, `check`, `typecheck`, `test`, `worktree` as in the file. If
     the project defines one already, keep its behaviour and move it into the
     task graph: a workspace script plus a task in `turbo.json`.
   - `devDependencies.turbo`: the version in the file.
3. Make each workspace define `typecheck` (and `test`, `build`, `setup`, `dev`
   where it has them) as scripts in its own `package.json`; no workspace script is
   needed for tasks it does not have. Do not add a `transit` script.
4. Copy `.githooks/pre-commit` (keep it executable) and
   `.github/workflows/ci.yml` if the project has none; otherwise keep one
   `check` job running `bun install --frozen-lockfile` and `bun run check`,
   with `# starters:ci-setup` before the install and `# starters:ci-jobs`
   after the job.
5. Apply the inserts in `layer.json`: `.turbo/` in `.gitignore`, the gate
   line in `AGENTS.md`, the check rows in `README.md`.
6. `bun install` (sets the hook), `bun run fix` (formats and sorts imports in what you copied or merged), `bun run typecheck` twice (the second run is cached), then `bun run check`.
