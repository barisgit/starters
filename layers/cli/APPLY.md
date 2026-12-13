# Apply cli by hand

Run from the project root. Requires the local-server layer (the `server`
capability: contract, runtime and `apps/server`). The CLI starts that server
and imports only `@<name>/contract` and `@<name>/runtime`.

1. Copy from `layers/cli/files`, replacing `__PROJECT__` with the project name
   and `__PROJECT_ENV__` with its upper-case, underscore form (`my-rig` gives
   `MY_RIG`), every file the project lacks: `apps/cli/` (package.json,
   tsconfig.json, `src/*`) and `test/conformance/cli-conformance.test.ts`.
2. Merges:
   - `package.merge.json` into `package.json`: script
     `"cli": "bun apps/cli/src/main.ts"`.
   - `test/conformance/policy.merge.json` into `policy.json`:
     `"apps/cli": ["packages/contract", "packages/runtime"]` under `imports`.
3. Insert above `<!-- starters:readme -->` in `README.md` the "Agent CLI"
   section from `layer.json` (the `bun run cli` examples and the note that the
   CLI starts the server).
4. Dependencies (in `apps/cli/package.json`): `@stricli/core`, `@orpc/client`,
   `@orpc/contract`, `zod` and workspace deps on contract and runtime; the
   server workspace as a devDependency, so the task graph orders it (and the
   addon build) before the CLI's tests. If the project's actions differ from `probe`, edit `src/run.ts`: one
   `buildCommand` per contract action, flags checked by the contract's
   schemas.
5. `bun install`, `bun run fix` (formats and sorts imports in what you copied or merged), `bun run cli --help` (lists commands and exit codes),
   `bun run cli devices list --fake`, then `bun run check`.
