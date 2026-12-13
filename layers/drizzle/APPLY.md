# Apply drizzle by hand

`bun run add drizzle <dir>` does every step it can and lists the rest. Use
these steps for what it reported, or to apply the layer without it. Paths
are relative to `layers/drizzle/files` and the project root. When copying by
hand, replace `__PROJECT__` with the project's package name. The layer needs
a Turborepo root and cannot join a project with another `orm` layer.

1. Copy the files the project lacks: `packages/db/` (including `drizzle/`)
   and `test/conformance/drizzle-conformance.test.ts`. If the project
   already has a `packages/db`, it has another ORM; stop.
2. Copy `GUIDE.md` to `docs/layers/drizzle.md`.
3. Apply the JSON merges (objects merge by key, arrays gain the values they
   lack, other values are replaced):
   - `biome.merge.json` into `biome.json`: ignore `packages/db/drizzle`
     (generated), allow console in `packages/db/scripts`.
   - `test/conformance/policy.merge.json` into
     `test/conformance/policy.json`: `packages/db` imports no workspace;
     others may import its entry and `./testing`.
4. Add `AGENTS.md` above `<!-- starters:layers -->`:
   `- [drizzle](docs/layers/drizzle.md): ` followed by GUIDE.md's title.
5. Add `drizzle` to `starters.layers` in `package.json`.
6. Run `bun install`, `bun run fix` (formats and sorts imports in what you
   copied or merged), then `bun run check`. The tests run on PGlite; no
   database is needed. To apply the migrations to a database, run
   `DATABASE_URL=... bun run --cwd packages/db migrate`.
