# Rust toolchain: one pinned toolchain and rustfmt edition

The Rust toolchain every checkout and CI use, shared by the layers that
build Rust. rustup reads `rust-toolchain.toml` and installs the pinned
version, with clippy and rustfmt, on first use.

## Layout

```text
rust-toolchain.toml   the pinned channel and components
rustfmt.toml          edition 2024 formatting
```

## Rules

- Bump the channel deliberately, in its own change: a new clippy brings new
  lints, and warnings fail the gate. Fix what it finds in the same change.
- CI runs `rustup toolchain install` once before the parallel cargo tasks, so
  they do not race to install it.

## Mistakes to avoid

- `cargo +nightly` or a global `rustup default` in scripts: everything runs
  on the pinned toolchain or the result differs between machines.

## Remove

Remove with the last layer that builds Rust: delete both files.
