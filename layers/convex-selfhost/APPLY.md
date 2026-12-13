# Apply convex-selfhost by hand

`bun run add convex-selfhost <dir>` does every step it can and lists the
rest. Paths are relative to `layers/convex-selfhost/files` and the project
root; when copying by hand, replace `__PROJECT__` with the project's package
name. The layer requires `convex` and Docker.

1. Copy `convex-selfhost/compose.yml`, `scripts/selfhost-compose.ts` and
   `scripts/selfhost-up.ts`. Copy `GUIDE.md` to
   `docs/layers/convex-selfhost.md`.
2. Check the convex layer's self-hosted handling is still in the project:
   `apps/web/src/env.ts` prefers `CONVEX_SITE_URL_SELFHOST` over
   `CONVEX_SITE_URL`, and `packages/backend/scripts/setup.ts` treats
   `CONVEX_SELF_HOSTED_URL` as a configured deployment and pushes without
   waiting for Convex dev. Restore either from `layers/convex/files` if it
   was removed.
3. Apply the JSON merge `package.merge.json` into `package.json`: scripts
   `selfhost:up`, `selfhost:down`, `selfhost:logs`.
4. Apply the inserts from `layer.json`, each directly above its anchor line:
   - `README.md` above `<!-- starters:readme -->`: the "Self-hosted Convex"
     section.
   - `AGENTS.md` above `<!-- starters:layers -->`:
     `- [convex-selfhost](docs/layers/convex-selfhost.md): ` followed by
     GUIDE.md's title.
5. Add `convex-selfhost` to `starters.layers` in `package.json`.
6. No dependencies. Run `bun install` and `bun run check`, then
   `bun run selfhost:up`, `bun run setup` and `bun run dev` to use it.
