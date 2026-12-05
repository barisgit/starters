__PROJECT__: Bun + Turborepo + Biome, strict TypeScript. A local server owns
the devices and serves a page and a typed API; an agent CLI and the page are
its clients; a Rust crate does the device work behind a napi-rs addon.

## Seams

```mermaid
flowchart LR
  agent[agent] --> cli[apps/cli]
  browser[browser] --> page[apps/server/web]
  cli -- "HTTP /rpc + contract header" --> server[apps/server]
  page -- "HTTP /rpc" --> server
  server --> core[packages/core]
  core -- "NativeApi" --> native[packages/native]
  native --> crate[crates/devices]
  core -. "--fake" .-> sim[fake-devices]
```

```text
apps/server/        Bun.serve: page (HTML import) + /rpc; src/main.ts is its composition root
  web/                the page (React, React Query); ?item=<id> holds the shown device
apps/cli/           agent CLI (citty); src/main.ts is its composition root
packages/contract/  oRPC contract: schemas, errors, CONTRACT_VERSION
packages/core/      router, Devices (one action per device), probe, run log, clock, fakes
packages/runtime/   env, server file, server log, temp dirs: what CLI and server share
packages/native/    napi-rs binding of crates/devices; index.js/.d.ts generated, committed
packages/ui/        Base UI kit and theme tokens (styles.css)
crates/devices/     pure Rust: checksum and the driver seam (no driver yet)
test/conformance/   workspace boundary policy and its test
```

## Commands

| Command | What it does |
|---|---|
| `bun run setup` | Install and build the native addon. Rerun after Rust changes. |
| `bun run fake` | Server with simulated devices, hot reload, on http://127.0.0.1:8089/. |
| `bun run dev` | The same with the real device source. |
| `bun run cli <command>` | The agent CLI; `bun run cli --help` lists commands and exit codes. |
| `bun run check` | Lint, headers, typecheck, tests, clippy, rustfmt and cargo tests: the gate CI runs. |

Rust needs rustup; `rust-toolchain.toml` pins the toolchain, which rustup
installs on first use. Limits: Biome's (600 lines per file, 1000 per test
file, 80 per function, cognitive complexity 15, 4 parameters, no `any`),
clippy pedantic as errors (an `allow` needs a `reason`), and `bun run
headers`: every handwritten .ts, .tsx and .rs file opens with a comment
saying what it owns, and a .rs file stays within 600 lines.

## Agents using the CLI

Run `bun run cli <command> [--fake]`. It starts the server in the
background when none runs. Every call prints one JSON object on stdout
(`logs` prints text; `run --stream` prints NDJSON events first) and exits
with a code to branch on:

| Exit | Code | Means |
|---|---|---|
| 0 | OK | done; for run, the action passed |
| 1 | ERROR | unexpected failure |
| 2 | USAGE | bad command, flags or env; nothing sent |
| 3 | ACTION_FAILED | the action ran and failed; `error.data` has its result |
| 4 | SERVER_UNAVAILABLE | no server could be started or reached |
| 5 | SERVER_OUTDATED | the server speaks another contract version |
| 6 | SERVER_MODE | `--fake` against a real server, or the reverse |
| 10 | NO_DEVICE | no device with that id is attached |
| 11 | BUSY | an action runs on that device; `error.data.heldBy` names who |

On BUSY, wait and retry; never stop the server to take a device over.

## Safety invariants

- Only the server touches devices; the CLI and the page go through `/rpc`.
  The conformance policy keeps `core` and `native` out of the CLI.
- `/rpc` answers only its own origin (`apps/server/src/origin.ts`): another
  Host or Origin gets 403.
- Every call carries `x-__PROJECT__-contract`; another version is refused
  with SERVER_OUTDATED. Bump `CONTRACT_VERSION` on every breaking contract
  change.
- One action per device: a second is refused with BUSY naming the holder.
- The env is read once per entry point (`loadEnv`) and passed down; the
  router gets its dependencies in the oRPC context.
- Tests and `--fake` run the real router and actions over simulated devices
  (`packages/core/src/fake-devices.ts`); that is the only fake path. A new
  action adds a member to `Action` in the contract, a case in `perform`, a
  `run` subcommand and a fake behaviour.
