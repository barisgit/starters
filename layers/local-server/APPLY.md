# Apply local-server by hand

Run from the project root. Requires the bun-app layer (`layers/bun-app/APPLY.md`)
with its sample devices. Needs Bun and rustup.

## After `add local-server`

On an unchanged bun-app project, `add` does everything except four scripts in
the root `package.json`, where it keeps the project's own and reports the
layer's. Set them to the values it prints:

- `dev`, `fake`: build the addon first; only `fake` passes `--fake`. Until then
  `bun run fake` serves the real, empty device list.
- `check`: adds `headers`, clippy, rustfmt and the cargo tests.
- `fix`: also formats the Rust.

Then `bun run setup` and `bun run check`. Anything else it reports is a file or
value you changed: merge it with the step below that names it.

## Every step

1. Copy from `layers/local-server/files`, replacing `__PROJECT__` with the
   project name and `__PROJECT_ENV__` with its upper-case, underscore form
   (`my-rig` gives `MY_RIG`): `packages/native`, `crates/devices`, `Cargo.lock`,
   `scripts/headers.ts`, `apps/server/src/source.test.ts`,
   `test/conformance/local-server-conformance.test.ts`, and from
   `layers/rust/files` `Cargo.toml` (with this layer's `Cargo.toml` inserts),
   `rust-toolchain.toml`, `rustfmt.toml` and `clippy.toml`. If the project has
   its own `Cargo.toml` workspace, add `crates/devices` and `packages/native`
   to its members and its lints from the rust part's.
2. Replace bun-app's `apps/server/src/source.ts` and
   `apps/server/web/components/no-devices.tsx` with this layer's. If you changed
   `source.ts`, keep your source and add the addon as another.
3. Apply the merges (objects merge by key, arrays append, other values are
   replaced):
   - `package.merge.json` into `package.json`: `dev` and `fake` (replace
     bun-app's: they build the addon first), `native`, `check` (replaces the
     root's; it adds `headers`, clippy, `fmt-check` and `cargo-test`), `fix`,
     `headers`, `clippy`, `fmt-check`, `cargo-test`.
   - `apps/server/package.merge.json` into `apps/server/package.json`: the addon.
   - `turbo.merge.json` into `turbo.json`: `globalPassThroughEnv`, the `test`
     dependency on `^build`, the `@__PROJECT__/native` tasks (`setup` makes
     `bun run setup` build the addon) and the `//#clippy`, `//#fmt-check`,
     `//#cargo-test` tasks.
   - `biome.merge.json` into `biome.json`: exclude the generated
     `packages/native/index.js` and `index.d.ts`.
   - `test/conformance/policy.merge.json` into `policy.json`.
4. Inserts (text goes directly above the anchor line; `layer.json` holds the
   exact text): `README.md` above `<!-- starters:readme -->`, `.gitignore` above
   `# starters:gitignore`, `.github/workflows/ci.yml` above `# starters:ci-setup`
   (the Rust toolchain and cache) and `# starters:ci-jobs` (`native-drift`).
5. `cargo update -w` when the project kept its own `Cargo.lock` (the addon
   builds with `--locked`), then `bun install && bun run setup` (builds the
   addon; commit the generated `packages/native/index.js` and `index.d.ts`),
   `bun run fix` (formats and sorts imports in what you copied or merged), then
   `bun run check`. `bun run fake` serves http://127.0.0.1:8089/ with three
   simulated devices.
