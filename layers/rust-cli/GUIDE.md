# Rust CLI: clap, one JSON envelope, fixed exit codes, layered config

`crates/cli` (package `app-cli`, binary `__PROJECT__`) is the command line
over `app-core`, for people and agents: short text by default, and with
`--json` exactly one envelope on stdout and an exit code to branch on. It
owns all IO: the environment, config files, the items file, stdout and
stderr.

```mermaid
flowchart LR
  main[main.rs] --> args[args.rs: clap]
  main --> commands[commands.rs]
  commands --> config[config.rs: env + files]
  commands --> store[store.rs: items.json]
  commands --> core[app-core]
  main --> output[output.rs: stdout/stderr, exit code]
```

## Layout

```text
crates/cli/src/main.rs        composition root: parse, run (a panic becomes INTERNAL), print
crates/cli/src/args.rs        clap derive tree; values parsed by core's types; parse errors as USAGE
crates/cli/src/config.rs      the only environment reads; precedence; config files
crates/cli/src/commands.rs    each command: config, load, change through core, save
crates/cli/src/store.rs       load the items file; save atomically (temp file + rename)
crates/cli/src/report.rs      each command's result as JSON and as text; its warnings
crates/cli/src/diagnostic.rs  Code, the exit-code table, Diagnostic
crates/cli/src/output.rs      the only writes to stdout and stderr
crates/cli/tests/cli/         the built binary in a sandbox: commands, envelope, exit codes, config
```

## Commands

| Command | What it does |
|---|---|
| `moon run :check` | The gate: fmt, clippy, all tests, quality. |
| `cargo run -p app-cli -- --help` | Commands, flags and the exit-code table. |
| `cargo run -p app-cli -- items add "Buy milk"` | Add an item; `items list [--status open\|done]`, `items done\|reopen\|remove <id>`. |
| `cargo run -p app-cli -- config --json` | Each setting, its value and its source. |
| `cargo test -p app-cli --test cli` | The binary's integration suite alone. |

For an agent: pass `--json`, parse stdout as one object, branch on the exit
code and `diagnostics[].code`, never on `message`.

## Rules

- The envelope is the contract: `{ "ok", "result", "diagnostics" }`, one
  line on stdout, nothing else there. `ok` is true exactly when no
  diagnostic is an error; `result` is null when not ok. A diagnostic is
  `{ code, severity, message, hint? }`. Warnings ride along with `ok: true`
  (`items done` on a done item: UNCHANGED, exit 0, no write).
- Exit codes come from `Code::exit`, one exhaustive match: 0 ok (warnings
  allowed), 1 INTERNAL (a bug; a panic is caught and reported so), 2 USAGE
  (bad command, flag or value, including a bad title, id or status), 3
  CONFIG, 4 STORE, 5 NOT_FOUND. `--help` prints the table from the same
  code. Never renumber; add a code and give it a number.
- Parse errors: with `--json` anywhere before `--`, a USAGE envelope (clap's
  message, its tips and usage line as the hint), exit 2; otherwise clap's
  text on stderr. `--help` and `--version` print normally and exit 0.
- Values are parsed by core's own types in `args.rs` (`Title::parse`,
  `ItemId: FromStr`, `Status::ALL`), so the CLI and the library accept the
  same inputs and the help lists the possible values.
- Config precedence, per setting: flag `--store` > `__PROJECT_ENV___STORE` >
  `.__PROJECT__.toml`, the nearest walking up from the working directory >
  `$XDG_CONFIG_HOME/__PROJECT__/config.toml` (else `~/.config/...`) >
  default `$XDG_DATA_HOME/__PROJECT__/items.json` (else
  `~/.local/share/...`). Relative paths in a file resolve against that
  file's directory, others against the working directory. Every config file
  found is parsed even when an override wins, and an unknown key is a
  CONFIG error naming file and line: typos fail loudly. Empty variables
  count as unset.
- The environment is read only in `config.rs` (`Environment::read`);
  resolution takes it as a value, so it is testable without touching the
  process. Arguments are read only in `main.rs`.
- IO lives here, never in core. Saves are atomic: a temp file in the same
  directory, synced, renamed over the old file. A missing items file is an
  empty list; nothing is written until something changes. There is no
  lock, so one writer at a time: two commands changing the same file at
  once both load it, and the last save wins (two `items add` can issue one
  id). Something that writes concurrently needs a lock or a database first.
- All output goes through `output.rs`: the workspace lints flag `print!`,
  `eprintln!`, `dbg!` and `process::exit`; `main` returns `ExitCode`.
- A closed pipe on stdout (`items list | head -1`) is the reader's choice:
  the exit code stays the outcome's and nothing is said. Any other failed
  write to stdout (a full disk) is INTERNAL, exit 1, with the error on
  stderr, also under `--json`: the output is lost, so the code must not say
  it was done. Rust ignores SIGPIPE, so the write returns the error.
- Error types stay typed until the edge: each module's error converts to a
  `Diagnostic` with its code and a hint (`From<StoreError>`,
  `From<ConfigError>`, `From<ItemNotFound>`), and `?` does the rest.
- Workspace rules apply: `#[expect(..., reason = "...")]` only; `unsafe`
  only under `#[expect(unsafe_code, reason = "...")]`.

## The example: `items done 2 --json`

1. `main.rs` parses with clap; `ItemId` comes from core's `FromStr`.
2. `commands::run` resolves the config (`config.rs`), loads the items file
   (`store.rs`) and calls `Items::set_status`.
3. Unknown id: `ItemNotFound` becomes NOT_FOUND, exit 5, with a hint to list
   ids. Already done: `changed: false`, no write, and `Report::warnings`
   adds UNCHANGED. Otherwise `store::save` replaces the file atomically.
4. `output.rs` prints
   `{"ok":true,"result":{"item":{...},"changed":true},"diagnostics":[]}`
   and exits with the code's number.
5. Tests: `tests/cli/` runs the built binary with `HOME`, `XDG_*` and the
   working directory in a temp dir and no other environment. It covers each
   command, each exit code it can reach (1 is pinned by the unit test of the
   table), the envelope invariants on every `--json` run, an insta snapshot
   of one envelope, config precedence step by step, the usage envelope and
   stdout as a closed pipe and as `/dev/full`.

Add a command: a variant in `args.rs` with its values parsed by core types,
a branch in `commands.rs` returning a `Report` variant (with its text in
`report.rs`), new failure kinds as `Code` variants with an exit number, and
tests in `tests/cli/`.

## Mistakes to avoid

- Printing outside `output.rs`, or writing anything else to stdout under
  `--json`: an agent's parser breaks.
- Branching on `message` in tests or callers; assert `code` and fields.
- Renumbering an exit code or reusing one.
- `std::env::var` outside `config.rs`, or a setting read without recording
  its source.
- Writing the store in place (`fs::write` on the real path): a crash
  leaves half a file.
- A test that runs the binary without the sandbox: it reads and writes the
  real user's config and data.
- Validating a value in a command instead of in its type's parser.

## Remove

Delete `crates/cli` and its `[workspace.dependencies]` lines (`clap`,
`toml`, `tempfile`) if nothing else uses them, then `cargo check` to refresh
`Cargo.lock`. Core does not depend on the CLI.
