# Apply rust-cli by hand

Requires the rust-lib layer (`crates/core`, package `app-core`) and through
it the moon layer. Run from the project root.

1. Copy `layers/rust-cli/files/crates/cli/` to `crates/cli/`, replacing
   `__PROJECT__` with the project name and `__PROJECT_ENV__` with its
   upper-case, underscore form (`my-rig` gives `MY_RIG`) in contents and
   paths. If the project already has a CLI crate, merge by module instead:
   `diagnostic.rs` and `output.rs` carry the contract.
2. Insert above `# starters:cargo-dependencies` in `Cargo.toml` the lines
   missing from `[workspace.dependencies]` (rust-lib's are already there):

   ```toml
   clap = { version = "=4.6.10", features = ["derive"] }
   toml = { version = "=1.2.3", default-features = false, features = ["parse", "serde", "std"] }
   tempfile = "=3.27.0"
   ```

3. `cargo check --workspace` to add them to `Cargo.lock`; commit it.
4. Copy `GUIDE.md` to `docs/layers/rust-cli.md` and add its title as a line
   in `AGENTS.md`.
5. `cargo run -p app-cli -- --help` (commands and exit codes),
   `cargo run -p app-cli -- items add "Try it" --json`, then
   `moon run :check`.
