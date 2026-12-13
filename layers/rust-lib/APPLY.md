# Apply rust-lib by hand

Requires the moon layer (the Cargo workspace with `crates/*` members,
workspace lints, `quality-baseline.tsv`). Run from the project root.

1. Copy `layers/rust-lib/files/crates/core/` to `crates/core/`. If the
   project already has a `crates/core`, rename the copy's directory and keep
   its package name `app-core` or choose another.
2. Insert above `# starters:cargo-dependencies` in `Cargo.toml` the lines
   missing from `[workspace.dependencies]`:

   ```toml
   serde = { version = "=1.0.230", default-features = false, features = ["alloc", "derive"] }
   thiserror = { version = "=2.0.21", default-features = false }
   serde_json = "=1.0.157"
   proptest = { version = "=1.12.0", default-features = false, features = ["std"] }
   insta = { version = "=1.49.0", features = ["json"] }
   ```

   Where the project already pins one of them at another version, keep one
   pin for the workspace; `serde` and `thiserror` keep
   `default-features = false` so core still builds for targets without
   `std` (a binary enables `std` through its own dependencies).
3. `cargo check --workspace` to add the crates to `Cargo.lock`, then commit
   it with the change (tasks run with `--locked`).
4. Copy `GUIDE.md` to `docs/layers/rust-lib.md` and add its title as a line
   in `AGENTS.md`.
5. `moon run :check`.
