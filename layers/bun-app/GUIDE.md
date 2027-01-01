# Bun app: Bun.serve, oRPC and a React page with TanStack Query

One Bun process serves a React page (bundled from its HTML import) and a typed
oRPC API on `/rpc`; the page reads it through TanStack Query (React Query). No framework, no
database, no build step. The sample probes devices, and is meant to be deleted.

```mermaid
flowchart LR
  page[apps/server/web] -- "/rpc + contract header" --> server[apps/server]
  server --> core[packages/core]
  server --> source[source.ts]
  source -- Driver --> sim[fake-devices]
```

## Layout

```text
apps/server/src/main.ts      composition root: env, log, source, Devices, Bun.serve, server file
apps/server/src/origin.ts    /rpc answers only its own Host and Origin
apps/server/src/source.ts    where the sample's devices come from
apps/server/src/fake.ts      simulated devices and a temp cache
apps/server/web/             the page: React Query over the oRPC client; ?item=<id> holds the shown device
packages/contract/           oRPC contract: schemas, errors, CONTRACT_VERSION, version guard
packages/core/               router, Devices (one action per device), probe, feed, run log, clock, fakes
packages/runtime/            env, server file, server log, temp dirs
bunfig.toml                  Tailwind for the page's CSS
```

## Commands

| Command | What it does |
|---|---|
| `bun run dev` | The server on http://127.0.0.1:8089/, restarting on edits. |
| `bun run fake` | The same, always with simulated devices. |
| `bun run check` | Lint, typecheck and tests. |

## Rules

- Only the server imports `core`; the page and any other client go through
  `/rpc`. The conformance policy holds this, and keeps the contract importing
  only zod and `@orpc/contract`, so any client can load it.
- The contract is the API: schemas and errors live in `packages/contract`,
  the server implements it with `implement(contract)`, clients call it through
  a `ContractRouterClient<Contract>`. A change there is a compile error on
  whichever side is stale (`contract.ts`, `router.ts`, `web/lib/api.ts`).
- Every call carries `x-__PROJECT__-contract`; `contractMismatch` in
  `base.ts` is the router's first middleware and refuses another version with
  SERVER_OUTDATED. Bump `CONTRACT_VERSION` on every breaking change (removed
  or renamed procedure or field, narrowed input, new required input), not on
  additive optional fields. Reason: a client must never talk to a server
  started from other code.
- Refusals are declared errors (`runErrors`, `baseErrors`) with typed `data`,
  so clients branch on `code` and `data`, never on message text. Throw them
  with `errors.X(...)` from the handler, before returning a stream: a refusal
  must fail the call, not the first event.
- Streaming procedures output `eventIterator(ActionEvent)`; a stream ends after
  exactly one `done`. An action outlives its client: `Devices.start` records
  the result and run-log line even if nobody reads the stream.
- One action per device (sample). `Devices` holds who runs what; a second run is BUSY
  naming the holder. The device is freed before `done` is pushed, so a client
  that saw `done` can start the next run.
- `/rpc/*` answers only `127.0.0.1:<port>` or `localhost:<port>` Hosts and
  matching Origins (`origin.ts`), else 403: simple cross-site requests skip
  CORS preflight and DNS rebinding can aim another name at loopback.
- The env is read once per entry point (`loadEnv`) and passed down; the router
  gets its dependencies through the oRPC context (`CoreContext`), so no
  module in `core` reads env or holds state.
- Device IO sits behind `Driver` (`core/src/driver.ts`). `simulatedDriver(...)`
  is the only fake path: add behaviour to `fake-devices.ts`, not a second mock.
  Time goes through `Clock`; tests use `virtualClock`.
- Servers restart on edits (`bun --watch`), never hot-reload: that would
  rebuild `Devices` and drop the per-device lock mid-run.
- Run log (`<cache>/runs.jsonl`, append only) and server log (`server.log`)
  are the record of what ran. `<cache>/server.json` (`server-file.ts`), claimed
  atomically, keeps one server per checkout and tells other processes where it
  listens; `readServerFile`, `readServerLog` and `followServerLog` are for them.

## The sample: probe, contract to page

1. `contract.ts`: `Action` is a discriminated union (`probe` with `passes`),
   `ActionEvent` the stream (phase, progress, log, done), `runErrors` NO_DEVICE
   and BUSY, `contract.devices.{list, run, follow}` the procedures.
2. `router.ts`: `run` checks `isAttached` and `runOn`, throws NO_DEVICE or BUSY,
   else returns `devices.start(input, context).read()`. `follow` replays a
   running action's events to a second client.
3. `devices.ts`: `start` registers the run, `perform` switches on the action,
   `finish` writes the run log, stores `last`, frees the device, pushes `done`.
   `feed.ts` keeps every event so late followers see them all.
4. `probe.ts`: reads blocks via `Driver.readBlock`, folds `crc32` across blocks,
   compares with the device's reported checksum per pass.
5. `fake-devices.ts`: three devices; `dev-3` reports a wrong checksum so a probe
   fails.
6. `web/lib/api.ts`: client with the contract header, `errorText` mapping every
   `ErrorCode`; `web/lib/runs.ts` streams `run` and `follow` into one view per
   device; `web/components/device-panel.tsx` renders it with the UI kit.
7. Tests: `router.test.ts` (over virtual time), `origin.test.ts`, `env.test.ts`,
   `server-log.test.ts`, `selection.test.ts`, `bun-app-conformance.test.ts`.

Add an action: a member of `Action` (`ActionName` fails to compile when one is
missing), a case in `perform`, a function like `probe.ts`, fake behaviour, a
page control.

## Replace the sample

The devices are disposable. Write your own procedure first, following the
probe, then delete what only the sample uses:

| Delete | Edit | Keep |
|---|---|---|
| `packages/core/src/`: `devices`, `probe`, `feed`, `run-log`, `driver`, `fake-devices`, `clock` | `router.ts`: your handlers; drop `cache` and `devices` from `CoreContext`. `router.test.ts`: test them instead. `packages/core/package.json` `exports`: `./router` only | the version guard in `router.ts` |
| `apps/server/src/`: `source.ts`, `fake.ts` | `main.ts`: drop `openSource`, `Devices` and `realClock`; pass `{ log }` as the context and `fake: false` to the server file | `main.ts`, `origin.ts` |
| `apps/server/web/`: `components/`, `lib/runs.ts`, `lib/selection.ts` and its test | `app.tsx`: your page; `main.tsx` and `lib/page.ts`: drop `runs`; `lib/api.ts`: `errorTitles` | `index.html`, `styles.css`, `lib/api.ts` |
| everything after `export * from "./base"` in `contract.ts` | `contract.ts`: your procedures, `Contract` and `ErrorCode` | `base.ts` |
| `__PROJECT_ENV___FAKE_OWNER` in `env.ts` and its test | `policy.json` `surfaces` of `packages/core`: `router` only. `package.json`: drop `fake` | the rest of `packages/runtime` |

Also drop the sample's terms from CONTEXT.md and its lines from README.md. Keep
`feed.ts` if your work streams progress to several clients, and `clock.ts` if it
waits. With the `playwright` layer, rewrite `apps/e2e/journeys/probe.spec.ts` for
your page and change the command in `apps/e2e/src/servers.ts` from `bun run fake`
to `bun run dev`. `local-server` and `cli` are built on the devices: with those,
change the devices rather than deleting them.

## Mistakes to avoid

- Importing `@__PROJECT__/core` from the page: the conformance test fails; call
  `/rpc`.
- Adding a procedure or error without updating `errorTitles` in `web/lib/api.ts`
  (typed `Record<ErrorCode, string>`): it fails to compile.
- Forgetting `CONTRACT_VERSION` on a breaking change: old clients get wrong
  data instead of SERVER_OUTDATED.
- Throwing a refusal inside an async generator handler: it fails the stream,
  not the call.
- Logging declared refusals (BUSY, SERVER_OUTDATED) as server errors: a page
  polling every second fills the log. `logFailure` logs only undeclared ones.
- Reading env in `core`, or a `new Devices(...)` anywhere but the root
  and tests: a second instance has its own locks.
- Hot reload instead of `--watch`, or `setTimeout`/`Bun.sleep` in an action
  instead of the `Clock`.
- Starting the server from another directory: Bun reads `bunfig.toml` where it
  starts, and without it the page has no styles.
- Binding the server beyond `127.0.0.1` or loosening `isLocalRequest`: the API
  has no sign-in.

## Remove

Remove the layers that need this one first (`playwright`, `cli`, `local-server`). Delete
`apps/server`, `packages/{contract,core,runtime}`, `bunfig.toml` and
`test/conformance/bun-app-conformance.test.ts`. Undo the merges: the `dev`
script (back to `turbo run dev`) and `fake`, the `@opentelemetry/api` and
`bun-plugin-tailwind` devDependencies, `TMPDIR` in `turbo.json`, the policy
entries of the removed workspaces. Remove the inserts: README "Run the app", the
CONTEXT.md terms, the `.gitignore` line `.cache/`.
