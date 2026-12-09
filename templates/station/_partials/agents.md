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
apps/cli/           agent CLI (stricli); src/main.ts is its composition root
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
| `bun run fake` | Server with simulated devices, restarting on edits, on http://127.0.0.1:8089/. |
| `bun run dev` | The same with the real device source. |
| `bun run cli <command>` | The agent CLI; `bun run cli --help` lists commands and exit codes. |
| `bun run check` | Lint, headers, typecheck, tests, clippy, rustfmt and cargo tests: the gate CI runs. |

Rust needs rustup; `rust-toolchain.toml` pins the toolchain, which rustup
installs on first use. Beyond the Biome limits under Quality gates: clippy
pedantic as errors (an `allow` needs a `reason`), and `bun run headers`:
every handwritten .ts, .tsx and .rs file opens with a comment saying what it
owns, and a .rs file stays within 600 lines.

## Stack rules

- The CLI uses @stricli/core because it refuses unknown flags and extra
  arguments; `main.ts` maps its refusals, a boolean flag given a value
  (`--fake=yes`) and a group named alone to USAGE (exit 2) with JSON.
- `apps/cli` alone sets `skipLibCheck` (see its tsconfig). `@opentelemetry/api`
  is a dev dependency only because `@orpc/shared`'s typings reference it, so
  the rest keeps library checks on.
- Servers restart on edits (`bun --watch`), never hot-reload: a hot reload
  would rebuild `Devices` in the same process and drop the per-device lock
  while a run continues. A cut-off run exits 4 (SERVER_UNAVAILABLE); rerun it.
- Tests and `--fake` replace device IO only; the checksum stays the addon's,
  so they need it built (`bun run setup`; turbo builds it before tests).

## Agents using the CLI

Run `bun run cli <command> [--fake]`. It starts the server in the
background when none runs. Every call prints one JSON object on stdout
(`logs` prints text; `run --stream` prints NDJSON events first) and exits
with a fixed code to branch on: `bun run cli --help` lists them, and
`apps/cli/src/outcome.ts` owns them. On BUSY, wait and retry; never stop the
server to take a device over.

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
