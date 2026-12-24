# Apply moon by hand

The root of a new Rust project; generate one with `starters new <dir>
--layers moon` rather than adding it. To bring an existing Cargo workspace
to the same shape, from its root:

1. Copy from `layers/moon/files` what the project lacks: `.prototools`,
   `.moon/`, `moon.yml`, `.cargo/config.toml`,
   `crates/xtask/`, `quality-baseline.tsv`, `.github/workflows/ci.yml`, and
   `rust-toolchain.toml`, `rustfmt.toml`, `clippy.toml` from `layers/rust/files`.
2. Merge into the project's `Cargo.toml` the rust part's (`layers/rust/files`)
   and this layer's `Cargo.toml` inserts: `members` covering `crates/*`, the
   `[workspace.package]` fields, `[workspace.lints]` and `[profile.release]`;
   move every crate's dependency versions into `[workspace.dependencies]`
   with exact pins and give every crate `[lints] workspace = true`.
3. Apply the inserts in `layer.json` to `AGENTS.md`, `README.md` and
   `.gitignore`.
4. `proto install`, then `moon run :check`. Fix what clippy and quality find;
   for debt the project cannot pay yet, record it in `quality-baseline.tsv`
   rather than loosening a lint.
