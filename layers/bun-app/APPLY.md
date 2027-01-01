# Apply bun-app by hand

Run from the project root. Requires the `turbo` root (or equivalent workspaces
and `turbo.json`), baseline and the web layer's UI kit (the page imports its
components). Needs Bun only. The project must have no other `backend` layer.

1. Copy from `layers/bun-app/files`, replacing `__PROJECT__` with the project
   name and `__PROJECT_ENV__` with its upper-case, underscore form (`my-rig`
   gives `MY_RIG`), every file the project lacks: `apps/server`,
   `packages/{contract,core,runtime}`, `bunfig.toml` and
   `test/conformance/bun-app-conformance.test.ts`.
2. Apply the merges (objects merge by key, arrays append, other values are
   replaced):
   - `package.merge.json` into `package.json`: scripts `dev` (replaces the
     root's `turbo run dev`) and `fake`; devDependencies `@opentelemetry/api`
     (`@orpc/shared` typings reference it) and `bun-plugin-tailwind`. If another
     app already has a dev server, keep its `dev` and name this one differently.
   - `turbo.merge.json` into `turbo.json`: `globalPassThroughEnv`.
   - `test/conformance/policy.merge.json` into `policy.json`: the imports and
     surfaces of the new workspaces.
3. Inserts (text goes directly above the anchor line; `layer.json` holds the
   exact text): `README.md` above `<!-- starters:readme -->`, `CONTEXT.md` above
   `<!-- starters:context -->`, `.gitignore` above `# starters:gitignore`.
4. Keep the versions the project already pins for `@orpc/*`, `zod`,
   `@tanstack/react-query`, `react` and `react-dom`.
5. `bun install`, `bun run fix` (formats and sorts imports in what you copied or
   merged), then `bun run check`. `bun run fake` serves http://127.0.0.1:8089/
   with three simulated devices.
