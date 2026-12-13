# Apply rust-service by hand

For a moon project with `crates/core` (rust-lib) and the UI kit (web). Run
from the project root; replace `__PROJECT__` with the project name and
`__PROJECT_ENV__` with its variable prefix.

1. Copy `crates/service`, `apps/console`, `packages/openapi` and
   `test/conformance/rust-service-conformance.test.ts` from
   `layers/rust-service/files`.
2. Add the `Cargo.toml` insert from `layer.json` to
   `[workspace.dependencies]` (skip a crate the project already pins; keep
   one version), then `cargo build -p app-service` and commit `Cargo.lock`.
3. Merge `biome.merge.json` into `biome.json` and
   `test/conformance/policy.merge.json` into `test/conformance/policy.json`.
4. Apply the README and CONTEXT.md inserts.
5. `bun install`, `bun run --cwd packages/openapi generate`, then
   `moon run :check`.
