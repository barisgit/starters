# starters

Generates new projects with the primitives they otherwise get months later:
strict TypeScript, Biome, a pre-commit hook, one `check` command that CI runs,
env validation, a logger, a registry, a boundary conformance test and one
end-to-end path. A project is a stack of layers; each brings a finished
example feature and a guide (`docs/layers/<name>.md`) so agents use its tools
well from the start.

```sh
bun install
bun run new ../my-app --layers convex           # name defaults to the directory name
bun run new ../my-rig --layers cli --name my-rig
bun run add storybook ../my-app                 # add a layer to a generated project
bun run new --help                              # layers, tiers and capabilities
```

Paths are relative to this checkout. From inside a project, run
`bun <this checkout>/src/cli.ts add <layer>`. Then follow the generated
project's README (`bun run setup`, `bun run dev`). `bun run check` here, and
projects with the local server, need rustup; its toolchain is pinned by
`rust-toolchain.toml` and installs on first use. Projects with the sql layer
need Docker for their local Postgres; `bun run check` does not.

| Layer | Tier | Provides | Requires | What it is |
|---|---|---|---|---|
| `baseline` | supported | baseline | | Biome, strict TypeScript, pre-commit hook, CI, AGENTS.md, boundary conformance scan. Always present. |
| `turbo` | supported | root | baseline | Turborepo root with Bun workspaces in `apps/` and `packages/`. Always present. |
| `web` | supported | web | root | Base UI kit in `packages/ui`: light and dark themes, brand tokens. |
| `web-app` | part | web-app | root, web | The web app's shell, sign-in, `packages/domain` and journey harness, shared by convex and sql. |
| `convex` | supported | backend, convex, auth | root, web, web-app | TanStack Start app on Convex with Better Auth, Playwright + axe journeys, Vercel config. |
| `local-server` | supported | backend, server | root, web | Local server owning devices: Bun.serve page + oRPC API, Rust crate behind a napi-rs addon. |
| `drizzle` | supported | orm | root | Postgres schema, committed migrations and stores in `packages/db` (Drizzle, postgres.js); tests on PGlite. |
| `sql` | supported | backend, sql, auth | root, web, web-app, orm | TanStack Start app with an oRPC API and Better Auth on Postgres (Docker Compose per checkout), Playwright + axe journeys. |
| `cli` | supported | cli | server | Agent CLI (stricli) for the local server: JSON output, fixed exit codes. |
| `i18n` | recipe | i18n | convex, web | English and Slovenian copy (i18next), typed keys, language menu. |
| `storybook` | recipe | storybook | web | Storybook with a story per kit component, rendered with axe. |
| `convex-selfhost` | recipe | convex-selfhost | convex | Docker Compose self-hosted Convex backend and dashboard. |

`new` takes supported layers and fills what they require, so `--layers cli`
gives baseline, turbo, web, local-server and cli, and `--layers sql` brings
the `web-app` part. A part is never asked for by name. Two layers providing one
capability (convex, local-server and sql all provide `backend`) are refused.
Recipes are added to a generated project: `add` copies the files the project
lacks, merges JSON, fills `starters:` anchors, runs `biome check --write` on
what it wrote, and reports what it could not do with the layer's APPLY.md
steps. It never overwrites a JSON value. It overwrites a file only when the
layer `replaces` it (i18n's translated screens, convex-selfhost's env reader)
and the project's copy is still what `new` generated; a changed file is
reported. After merging by hand, run `bun run fix` in the project.

## Commands

| Command | What it does |
|---|---|
| `bun run check` | Lint, typecheck and unit tests here, then every combination of supported layers (a pairwise cover beyond sixteen), every recipe on its minimal base and all recipes added to one base, each generated into a temp dir with its own install and `bun run check`; `add` must report nothing. CI runs this. |
| `bun run check:templates [layer...]` | Only the generated part, optionally for some layers. Writes `.scratch/check-templates.json`; a failing project's directory is kept and printed. |
| `bun run e2e <layer>` | Generates a project with the layer and runs its CI's e2e job steps: the browser journeys on the dev and the built server (Docker for sql). CI runs it for convex and sql. |
| `bun run lock` | Refreshes `layers/turbo/bun.lock`, which covers every supported layer, after a layer's manifests change. |
| `bun run fix` | Formats and applies safe lint fixes. |

See [AGENTS.md](AGENTS.md) for the layout and how to work on a layer.
