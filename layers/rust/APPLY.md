# Apply rust by hand

A part: it comes with the layer that requires it. Copy
`layers/rust/files/rust-toolchain.toml` and `rustfmt.toml` to the project
root if it has none; with its own, keep the project's channel and make sure
it lists the `clippy` and `rustfmt` components.
