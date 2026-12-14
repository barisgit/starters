# Apply local-server by hand

Run from the project root. Requires the `turbo` root (or equivalent
workspaces and `turbo.json`), baseline and the web layer's UI kit (the page
imports its components). Needs Bun and rustup.

1. Copy from `layers/local-server/files`, replacing `__PROJECT__` with the
   project name and `__PROJECT_ENV__` with its upper-case, underscore form
   (`my-rig` gives `MY_RIG`), every file the project lacks: `apps/server`,
   `packages/{contract,core,runtime,native}`, `crates/devices`, `Cargo.lock`,
   `bunfig.toml`, `scripts/headers.ts`,
   `test/conformance/local-server-conformance.test.ts`, and from
   `layers/rust/files` `Cargo.toml` (with this layer's `Cargo.toml` inserts),
   `rust-toolchain.toml`, `rustfmt.toml` and `clippy.toml`. If the project has
   its own `Cargo.toml` workspace, add `crates/devices` and `packages/native`
   to its members and its lints from the rust part's.
2. Apply the merges (objects merge by key, arrays append, other values are
   replaced):
   - `package.merge.json` into `package.json`: scripts `setup`
     (`bun install && turbo run setup`), `dev`, `fake`,
     `native`, `check` (replaces the root's; it adds `headers`, clippy,
     `fmt-check` and `cargo-test` to the gate), `fix`, `headers`, `clippy`,
     `fmt-check`, `cargo-test`; devDependencies `@opentelemetry/api`
     (needed because `@orpc/shared` typings reference it) and
     `bun-plugin-tailwind`.
   - `turbo.merge.json` into `turbo.json`: `globalPassThroughEnv`, the
     `test` dependency on `^build`, `@__PROJECT__/native#build`,
     `@__PROJECT__/native#setup` (so `bun run setup` builds the addon),
     `@__PROJECT__/native#test`, and the `//#clippy`, `//#fmt-check`, `//#cargo-test` tasks.
   - `biome.merge.json` into `biome.json`: exclude the generated
     `packages/native/index.js` and `index.d.ts` from `files.includes`.
   - `test/conformance/policy.merge.json` into `policy.json`: the imports and
     surfaces of the new workspaces.
3. Inserts (text goes directly above the anchor line; the layer's
   `layer.json` holds the exact text):
   - `README.md` above `<!-- starters:readme -->`: the "Run the local server"
     and "Devices" sections.
   - `CONTEXT.md` above `<!-- starters:context -->`: the terms Server,
     Device, Action, Run, Holder, Run log, Server log, Fake.
   - `.gitignore` above `# starters:gitignore`: `.cache/`, `target/`, `*.node`.
   - `.github/workflows/ci.yml` above `# starters:ci-setup`: `rustup toolchain
     install` and `Swatinem/rust-cache@v2`; above `# starters:ci-jobs`: the
     `native-drift` job (build the addon, `git diff --exit-code` on
     `packages/native/index.js` and `index.d.ts`).
4. Dependencies: the new workspaces pin `@orpc/{contract,server,client,
   tanstack-query}`, `zod`, `@tanstack/react-query`, `react`, `react-dom`;
   keep versions the project already pins. The page needs
   the workspace UI kit package as `@<name>/ui`; add it with the web layer.
5. `cargo update -w` when the project kept its own `Cargo.lock` (the addon
   builds with `--locked`), then `bun install && bun run setup` (builds the
   addon; commit the generated `packages/native/index.js` and `index.d.ts`),
   `bun run fix` (formats and sorts imports in what you copied or merged), then
   `bun run check`.
   `bun run fake` serves http://127.0.0.1:8089/ with three simulated devices.
