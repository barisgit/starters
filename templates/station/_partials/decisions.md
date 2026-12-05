## Stack

- **One server owns the devices.** The page and the CLI are clients over
  HTTP, so two tools never drive a device at once and BUSY can name the
  holder. The CLI starts the server headless when none runs, like adb.
- **oRPC contract** in its own package with a version header; the server
  refuses another version, so a stale page or CLI fails loudly.
- **The CLI is for agents**: citty commands, one JSON object per call and a
  fixed exit-code table. citty's own usage errors exit 1 with text, and it
  accepts unknown flags, so `apps/cli/src/dispatch.ts` finds the command,
  rejects undeclared flags and arguments, and maps citty's errors to USAGE
  (exit 2) with JSON.
- **Rust behind napi-rs.** `crates/devices` is pure Rust and testable with
  `cargo test`; `packages/native` only converts types. The addon's loader and
  typings are committed so TypeScript checks need no fresh build; CI's
  `native-drift` job regenerates them and fails on a diff.
- **The fake keeps the Rust path.** `--fake` and the tests replace device IO
  only; the checksum stays the addon's, so a probe always exercises the
  crate. Tests therefore need the addon built (`bun run setup`; turbo builds
  it before tests).
- **No driver ships.** The real device source is `crates/devices`, which
  finds nothing until a transport is added, so the server starts and lists
  no devices without `--fake`.
- **Dependencies are injected.** The server builds `Devices` with its native
  seam and clock and passes everything in the oRPC context; the page builds
  its API client, toasts and run store in `main.tsx`. No module-level state.
- **Headers check** (`scripts/headers.ts`): an ownership comment on every
  handwritten source file and a 600-line cap on Rust files, which no linter
  enforces.
- **Servers restart on edits** (`bun --watch`), never hot-reload: a hot
  reload rebuilds `Devices` inside the same process, dropping the per-device
  lock while a run continues. A restart cuts a running action off instead.
