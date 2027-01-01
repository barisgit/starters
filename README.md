# starters

Generates new projects with the primitives they otherwise get months later:
strict lints with fixed limits, a pre-commit hook, one `check` command that
CI runs, env validation, a logger, a registry, a boundary conformance test
and one end-to-end path. A project is a stack of layers on one of two roots,
`turbo` (Bun and TypeScript) or `moon` (Rust first); each layer brings a
finished example feature and a guide (`docs/layers/<name>.md`) so agents use
its tools well from the start.

```sh
bunx github:barisgit/starters new my-app --layers convex      # name defaults to the directory name
bunx github:barisgit/starters new my-reader --layers bun-app,playwright # local app, no Rust
bunx github:barisgit/starters new my-rig --layers cli --name my-rig
bunx github:barisgit/starters new my-tool --layers rust-cli    # moon root, Rust library and CLI
bunx github:barisgit/starters new my-svc --layers rust-service # moon root, Rust daemon: API, socket clients, page
bunx github:barisgit/starters add storybook my-app            # add a layer to a generated project
bunx github:barisgit/starters --help                          # layers, tiers and capabilities
```

Then follow the generated project's README (`bun run setup`, `bun run dev`;
on moon, `proto install` and `moon run :check`). `bun run check` here, and projects with `local-server`
or the moon root, need rustup; the toolchain is pinned by
`rust-toolchain.toml` and installs on first use. Moon projects need
[proto](https://moonrepo.dev/proto) 0.66.0 or newer, which installs the pinned moon. Projects with the sql layer
need Docker for their local Postgres; `bun run check` does not.

Running the generator needs only Bun and Git. bunx may reuse a copy up to a
day old; append `#<commit>` to the package for an exact version. In a checkout of this
repository, `bun install` once, then `bun run new` and `bun run add` take the
same arguments and use the checkout's layers. `skills/starters/` is an agent
skill that tells agents when and how to run it.

| Layer | Tier | Provides | Requires | What it is |
|---|---|---|---|---|
| `baseline` | supported | baseline | | AGENTS.md, OpenSpec, CONTEXT.md, README, worktree script. Always present. |
| `typescript` | part | typescript | baseline | Biome, strict TypeScript, Bun, boundary conformance scan; holds the Bun lockfile. |
| `rust` | part | rust | | The pinned Rust toolchain, rustfmt edition, and the workspace `Cargo.toml` with the one lint policy and `clippy.toml` limits. |
| `turbo` | supported | root, turbo, bun-workspaces | baseline, typescript | Turborepo root with Bun workspaces in `apps/` and `packages/`, hook and CI. The default root. |
| `moon` | supported | root, moon | baseline, rust | moon root over a Cargo workspace in `crates/`: `cargo xtask quality` for file length and limit debt, `moon run :check`, hook and CI. |
| `web` | supported | web | root, typescript, bun-workspaces | Base UI kit in `packages/ui`: light and dark themes, brand tokens. |
| `moon-bun` | part | bun-workspaces | moon, typescript | Bun workspaces under moon: `apps/*` and `packages/*` as moon projects, their scripts as tasks of `moon run :check`. |
| `bun-app` | supported | backend, bun-app | turbo, web | Local React app served by Bun.serve, with oRPC and TanStack Query. Simulated devices, no Rust. |
| `playwright` | supported | playwright | browser-tests, bun-app | Browser journey and CI for the local app, with or without the native addon. |
| `browser-tests` | part | browser-tests | turbo, web | Playwright and axe harness shared by the local and hosted apps. |
| `web-app` | part | web-app | turbo, web, browser-tests | Hosted shell, sign-in, `packages/domain` and error journeys shared by convex and sql. |
| `convex` | supported | backend, convex, auth | turbo, web, web-app | TanStack Start app on Convex with Better Auth, Playwright + axe journeys, Vercel config. |
| `local-server` | supported | server | bun-app, rust | Adds a Rust device crate and napi-rs addon to `bun-app`. |
| `drizzle` | supported | orm | turbo | Postgres schema, committed migrations and stores in `packages/db` (Drizzle, postgres.js); tests on PGlite. |
| `sql` | supported | backend, sql, auth | turbo, web, web-app, orm | TanStack Start app with an oRPC API and Better Auth on Postgres (Docker Compose per checkout), Playwright + axe journeys. |
| `cli` | supported | cli | server | Agent CLI (stricli) for the local server: JSON output, fixed exit codes. |
| `rust-lib` | supported | library | moon | `crates/core`: a pure, `no_std` library with the items example, unit, property and snapshot tests, doctests. |
| `rust-cli` | supported | cli | moon, library | clap CLI over the library: JSON envelope with typed diagnostics, fixed exit codes, layered config, integration tests. |
| `rust-service` | supported | cli, backend | moon, library, web | One binary: `run` is the daemon (axum API with OpenAPI, SQLite, systemd notify), the other commands its clients over a unix socket; a page on the UI kit with a client generated from `openapi.json`. |
| `i18n` | recipe | i18n | convex, web | English and Slovenian copy (i18next), typed keys, language menu. |
| `storybook` | recipe | storybook | turbo, web | Storybook with a story per kit component, rendered with axe. |
| `convex-selfhost` | recipe | convex-selfhost | convex | Docker Compose self-hosted Convex backend and dashboard. |

`new` takes supported layers and fills what they require, so `--layers cli`
gives baseline, turbo, web, bun-app, local-server and cli (with the typescript and
rust parts), `--layers rust-cli` gives baseline, moon, rust-lib and
rust-cli (with the rust part), `--layers rust-service` gives baseline,
moon, rust-lib, web and rust-service (with the rust, typescript and
moon-bun parts), and `--layers sql` and `--layers convex` include browser tests
through `web-app`. For local apps, request `playwright` at creation or run
`add playwright` later. A part is never asked for by name.
The root is turbo unless a layer requires moon;
`web` works on either, its Bun workspaces glued in by turbo or, under moon,
the moon-bun part. Two layers providing one capability are refused: convex,
bun-app, sql and rust-service all provide `backend`; `cli`, `rust-cli`
and `rust-service` provide `cli`; a turbo layer and a moon layer both bring
a `root`.

Older projects keep their existing files. On the next `add`, the generator
records `bun-app` for a pre-split `local-server` and `browser-tests` for a
pre-split `web-app`. It does not migrate their code or install new guides.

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
| `bun run check` | Lint, typecheck and unit tests here, then every combination of supported layers (a pairwise cover beyond twenty), every recipe on its minimal base and all recipes added to one base, each generated into a temp dir with its own install and gate (`bun run check`, or `moon run :check` on moon); `add` must report nothing. CI runs this. |
| `bun run check:templates [layer...]` | Only the generated part, optionally for some layers. Writes `.scratch/check-templates.json`; a failing project's directory is kept and printed. |
| `bun run e2e <layer>` | Generates a project with the layer and runs its CI's e2e job steps: the simulated local app (`playwright`), or dev and built servers (`convex`, `sql`; Docker for sql). CI runs all three. |
| `bun run lock` | Refreshes `layers/typescript/bun.lock`, which covers every supported layer, after a layer's manifests change. |
| `bun run fix` | Formats and applies safe lint fixes. |

See [AGENTS.md](AGENTS.md) for the layout and how to work on a layer.
