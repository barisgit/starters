# Rust toolchain: one pinned toolchain, rustfmt edition and lint policy

The Rust toolchain every checkout and CI use, and the one lint policy for
every crate, shared by the layers that build Rust (the moon root and the
local server). rustup reads `rust-toolchain.toml` and installs the pinned
version, with clippy and rustfmt, on first use.

## Layout

```text
rust-toolchain.toml   the pinned channel and components
rustfmt.toml          edition 2024 formatting
Cargo.toml            the workspace root: [workspace.lints], the lint policy
clippy.toml           the limits' thresholds
```

Anchors in `Cargo.toml`: `cargo-members` (the root layer's members),
`cargo-package` (`[workspace.package]` fields), `cargo-dependencies` (pinned
crates) and `cargo-profile` (`[profile.release]`).

## Rules

- Lints are set once, in `[workspace.lints]`: clippy pedantic plus the
  limits (`too_many_lines` 80, `cognitive_complexity` 15,
  `too_many_arguments` 4, `excessive_nesting` 4, thresholds in
  `clippy.toml`), `unsafe_code` denied, print macros, `dbg!`, `unwrap()` and
  `process::exit` flagged. They are warnings while you work; the gate denies
  them (`-D warnings`). Every crate opts in with `[lints] workspace = true`.
- Silence a lint only where it is wrong, with `#[expect(<lint>, reason =
  "...")]`: `allow_attributes` flags `#[allow]`, and an `expect` that stops
  firing fails. Unsafe code takes `#[expect(unsafe_code, reason = "...")]`;
  `unsafe_code` is denied rather than forbidden so the `#[allow]` that napi's
  macros generate compiles.
- Bump the channel deliberately, in its own change: a new clippy brings new
  lints, and warnings fail the gate. Fix what it finds in the same change.
- CI runs `rustup toolchain install` once before the parallel cargo tasks, so
  they do not race to install it.

## Mistakes to avoid

- `cargo +nightly` or a global `rustup default` in scripts: everything runs
  on the pinned toolchain or the result differs between machines.
- A per-crate `[lints]` table, or raising a threshold in `clippy.toml` to
  make the gate pass; split the code instead.

## Remove

Remove with the last layer that builds Rust: delete the four files.
