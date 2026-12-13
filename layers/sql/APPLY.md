# Apply sql by hand

`bun run add sql <dir>` does every step it can and lists the rest. Use these
steps for what it reported, or to apply the layer without it. Paths are
relative to `layers/sql/files` and the project root. When copying by hand,
replace `__PROJECT__` with the project's package name and `__PROJECT_ENV__`
with its upper-case, underscore form (`my-app` gives `MY_APP`). The layer
requires `web` (packages/ui), `web-app` (apply `layers/web-app/APPLY.md`
first), an `orm` layer providing `packages/db` with a
`migrate` script (`drizzle`) and a Turborepo root, and cannot join a project
with another `backend` layer such as `convex` or `local-server`.

1. Copy the files the project lacks: `apps/web/`, `apps/e2e/`,
   `packages/api/`, `packages/contract/`, `postgres/`,
   `scripts/postgres-up.ts`, `scripts/postgres-compose.ts` and
   `test/conformance/sql-conformance.test.ts`. For a file the project
   already has, keep the project's and carry over what the layer's version
   adds: an existing `apps/web` needs `src/orpc.ts`, the viewer in
   `src/routes/__root.tsx` and `src/auth/session.ts`, and the routes
   `src/routes/api/auth/$.ts` and `src/routes/api/rpc/$.ts`.
2. Copy `GUIDE.md` to `docs/layers/sql.md`.
3. Apply the JSON merges (objects merge by key, arrays gain the values they
   lack, other values are replaced):
   - `package.merge.json` into `package.json`: scripts `setup`
     (`bun install && turbo run setup`), `postgres:up`,
     `postgres:down`, `postgres:logs`, `test:e2e`; devDependency
     `@opentelemetry/api` (oRPC's types reference it).
   - `packages/db/package.merge.json` into `packages/db/package.json`: the
     `setup` script, so `bun run setup` migrates.
   - `biome.merge.json` into `biome.json`: ignore `routeTree.gen.ts`, allow
     console in `packages/api/src/log.ts`.
   - `turbo.merge.json` into `turbo.json`: the `build` task's `NITRO_PRESET`
     env and `.output/**` output, the `//#postgres:up` task, and
     `@__PROJECT__/db#setup` depending on it.
   - `test/conformance/policy.merge.json` into
     `test/conformance/policy.json`: the `apps/web`, `packages/api` and `packages/contract` imports and the
     `packages/api` `server` surface.
4. Apply the inserts from `layer.json`, each directly above its anchor line:
   - `README.md` above `<!-- starters:readme -->`: the "Run the web app"
     section (run, Deploy).
   - `CONTEXT.md` above `<!-- starters:context -->`: User, Item, Item status.
   - `.gitignore` above `# starters:gitignore`: `.output/`, `.vinxi/`,
     `.tanstack/`, `playwright-report/`, `test-results/`.
   - `.github/workflows/ci.yml` above `# starters:ci-jobs`, at the anchor's
     indentation: the `e2e` job.
   - `AGENTS.md` above `<!-- starters:layers -->`:
     `- [sql](docs/layers/sql.md): ` followed by GUIDE.md's title.
5. Add `sql` to `starters.layers` in `package.json`.
6. Dependencies come with the copied `package.json` files of the five
   workspaces; if `apps/web/package.json` already existed, add the layer's
   dependencies to it at the same exact versions.
7. Run `bun install`, then `bun run setup` (Docker: starts Postgres, writes
   `.env.local`, migrates), `bun run fix` (formats and sorts imports in what
   you copied or merged), then `bun run check`. Run `bun run test:e2e` with
   nothing on :3000 to check the journey.
