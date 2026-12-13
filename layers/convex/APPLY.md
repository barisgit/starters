# Apply convex by hand

`bun run add convex <dir>` does every step it can and lists the rest. Use
these steps for what it reported, or to apply the layer without it. Paths
are relative to `layers/convex/files` and the project root. When copying by
hand, replace `__PROJECT__` with the project's package name and
`__PROJECT_ENV__` with its upper-case, underscore form (`my-app` gives
`MY_APP`). The layer requires `web` (packages/ui), `web-app` (apply
`layers/web-app/APPLY.md` first) and a Turborepo root, and
cannot join a project with another `backend` layer such as `local-server`.

1. Copy the files the project lacks: `apps/web/`, `apps/e2e/`,
   `packages/backend/` (including `convex/_generated/` and `.gitignore`) and
   `test/conformance/convex-conformance.test.ts`. For a file the project
   already has, keep the project's and carry over what the layer's version
   adds: an existing `apps/web` needs the auth wiring in `src/routes/__root.tsx`,
   `src/router.tsx` and `src/routes/api/auth/$.ts`.
2. Copy `GUIDE.md` to `docs/layers/convex.md`.
3. Apply the JSON merges (objects merge by key, arrays gain the values they
   lack, other values are replaced):
   - `package.merge.json` into `package.json`: scripts `setup`
     (`bun install && turbo run setup`, which runs the backend's and e2e's
     `setup` scripts), `build:vercel`, `test:e2e`.
   - `biome.merge.json` into `biome.json`: ignore the generated files, allow
     console in `packages/backend`.
   - `turbo.merge.json` into `turbo.json`: the `build` task's `transit`
     dependency, Convex `env`, the `.env.local` input and the outputs.
   - `test/conformance/policy.merge.json` into
     `test/conformance/policy.json`: the `apps/web` and backend imports and the
     backend's `convex/_generated/` surface.
4. Apply the inserts from `layer.json`, each directly above its anchor line:
   - `README.md` above `<!-- starters:readme -->`: the "Run the web app"
     section (run, Deploy).
   - `CONTEXT.md` above `<!-- starters:context -->`: User, Item, Item status.
   - `.gitignore` above `# starters:gitignore`: `.output/`, `.vercel/`,
     `.vinxi/`, `.tanstack/`, `playwright-report/`, `test-results/`.
   - `.github/workflows/ci.yml` above `# starters:ci-jobs`, at the anchor's
     indentation: the `e2e` job.
   - `AGENTS.md` above `<!-- starters:layers -->`:
     `- [convex](docs/layers/convex.md): ` followed by GUIDE.md's title.
5. Add `convex` to `starters.layers` in `package.json`.
6. Dependencies come with the copied `package.json` files of the four
   workspaces; if `apps/web/package.json` already existed, add the layer's
   dependencies to it at the same exact versions.
7. Run `bun install`, then `bun run setup` (creates the local deployment and
   regenerates `convex/_generated/`), `bun run fix` (formats and sorts imports in what you copied or merged), then `bun run check`. Run `bun run
   test:e2e` with nothing on :3000 to check the journey.
