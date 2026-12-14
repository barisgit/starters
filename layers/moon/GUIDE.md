# moon root: Cargo workspace, workspace lints, `moon run :check`, hook and CI

The root of a Rust-first project: a Cargo workspace whose crates live in
`crates/*`, lints and limits set once for all of them, and moon running the
tasks, with one `check` task as the gate that the hook, CI and developers
share. proto pins moon; rustup pins Rust.

## Layout

```text
.prototools                 moon and proto versions; `proto install` installs them
.moon/workspace.yml         moon's projects; the pre-commit hook (vcs.hooks)
.moon/toolchains.yml        enables moon's Rust support
moon.yml                    the root project's tasks: fmt, clippy, test, quality, check, fix
Cargo.toml                  the rust part's workspace: members crates/*, pinned dependencies
Cargo.lock                  committed; every cargo task runs with --locked
.cargo/config.toml          the `cargo xtask` alias, also `--locked`
crates/xtask/               repository checks written in Rust: `cargo xtask quality`
quality-baseline.tsv        accepted limit debt, which may only shrink
.github/workflows/ci.yml    job `check`: proto and moon, the toolchain, `moon run :check`
```

Anchors: `cargo-dependencies` in `Cargo.toml`, from the rust part (layers
add their pinned crates), `tasks` in `moon.yml` (root tasks), `toolchains` in
`.moon/toolchains.yml`, `prototools` in `.prototools`, `ci-setup` and
`ci-jobs` in `ci.yml`.

## Commands

| Command | What it does |
|---|---|
| `proto install` | Installs moon and proto as `.prototools` pins them. Once per machine and pin. |
| `moon run :check` | Every project's `check`: here fmt, clippy, tests and quality. The gate CI runs. |
| `moon run root:test` | One task; moon runs it only when its inputs changed since the last pass. |
| `moon run :fix` | `cargo fmt --all`. |
| `cargo xtask quality` | File lengths and limit debt against `quality-baseline.tsv`; every crate takes the workspace lints. |

## Rules

- moon orchestrates, Cargo builds. Each task is one cargo command with
  `--locked` and lists its inputs (the `rust` file group), so moon serves an
  unchanged run from its cache and a stale `Cargo.lock` fails instead of
  being rewritten.
- `check` runs nothing itself: it depends on the gate's tasks. A new gate
  step is a task added to its `deps`, never a second command in CI or the
  hook.
- Lints are the rust part's one policy (`docs/layers/rust.md`). Here
  `cargo xtask quality` also fails a `crates/*/Cargo.toml` without `[lints]
  workspace = true`, and a limit lint's `expect` counts against
  `quality-baseline.tsv`.
- Pin each external crate once, exactly (`=1.2.3`), in
  `[workspace.dependencies]`; crates take it with `name.workspace = true`.
  After adding one, build once and commit `Cargo.lock` with it.
- The hook is defined in `.moon/workspace.yml`; moon writes it to
  `.moon/hooks/` and sets `core.hooksPath` on its first run, so a fresh
  checkout needs no setup step. That path is absolute and moon has no
  relative form: after moving a checkout, `moon sync hooks --force` points
  it at the new place. The hook runs fmt, clippy and quality for staged
  changes only. `--no-verify` skips what CI fails anyway.
- CI has one `check` job running `moon run :check`, once per change. Other
  layers add steps at `ci-setup` and jobs at `ci-jobs`.

## The example

`cargo xtask quality` holds what clippy cannot: no `.rs` file Git tracks or
would add (untracked, not ignored) over 600 lines (1000 for tests), and no
more limit-lint `expect`s than recorded, and no crate in `crates/*` whose
`Cargo.toml` lacks `[lints] workspace = true`.
`quality-baseline.tsv` starts empty of debt. To accept a long file or an
`expect(clippy::too_many_lines)` for now, add its line there; when the code
shrinks, the check fails until the line is lowered or removed, so the debt
only goes down. The modules of `crates/xtask/src/` that decide (source
measuring, manifest reading, baseline parsing, the assessment) have their
unit tests beside them.

## Mistakes to avoid

- A task without `inputs`, or reading a file outside them: moon reruns it
  every time, or worse, serves a stale pass from the cache.
- `cargo` without `--locked` in a task: CI would silently resolve new
  versions.
- Editing `.moon/hooks/`: moon rewrites it; change `vcs.hooks`.
- A version range in a crate's own `Cargo.toml` instead of the workspace pin.

## Remove

moon is the project's root and is not removed on its own.
