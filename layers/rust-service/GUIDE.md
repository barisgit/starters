# Rust service: one binary, daemon and socket clients, axum API with OpenAPI, SQLite, a page

`crates/service` (package `app-service`, binary `__PROJECT__`) is a
long-running service over `app-core`. `__PROJECT__ run` is the daemon: the
only process that opens the database, serving one HTTP API on a unix socket
and a TCP address. Every other command is a client of that API over the
socket. The page in `apps/console` is a third client, on TCP, with types
generated from the API's OpenAPI document.

```mermaid
flowchart LR
  cli["__PROJECT__ items ..."] -->|unix socket| api
  page["apps/console (browser)"] -->|TCP /api| api
  subgraph daemon["__PROJECT__ run"]
    api["api.rs: axum + aide"] --> store["store.rs: SQLite"]
    api --> core["app-core: Title, Status"]
  end
  api -. "openapi" .-> doc["crates/service/openapi.json"] -. "bun run generate" .-> gen["schema.gen.ts"]
```

## Layout

```text
crates/service/src/lib.rs          the daemon's side, a library so tests drive it: api, dto, store, daemon, systemd
crates/service/src/api.rs          routes and their document, built together by aide; /api/openapi.json; the page (--web)
crates/service/src/api/            items.rs: the handlers; responses.rs: errors as {code, message}, 201, 422 for bad input
crates/service/src/dto.rs          wire types with JSON Schema (schemars); Status mirrors core's, exhaustively
crates/service/src/store.rs        SQLite: migrations, WAL, ids that are never reused
crates/service/src/daemon.rs       bind TCP and the socket, serve both, stop on SIGTERM/SIGINT
crates/service/src/systemd.rs      READY, WATCHDOG and STOPPING; nothing without systemd
crates/service/src/main.rs         the binary: args, config, commands (clients), client (hyper over the socket), report, diagnostic, output
crates/service/migrations/         one SQL file per schema change, applied in order at start
crates/service/openapi.json        the API's document, committed; the page's types come from it
crates/service/deploy/             an example systemd unit
crates/service/tests/              api.rs: every route on an in-memory database; daemon.rs: the built binary end to end
apps/console/                      Vite + React on the UI kit; src/api/client.ts the typed client
packages/openapi/                  schema.gen.ts, the API's types from openapi.json; codegen.ts writes them, with its drift test
packages/openapi/moon.yml          the drift test's inputs include openapi.json
```

## Commands

| Command | What it does |
|---|---|
| `moon run :check` | The gate: the Rust tasks, the console's typecheck and build, and the types' drift test. |
| `cargo run -p app-service -- run --web apps/console/dist` | The daemon on 127.0.0.1:8090 and its socket, with the built page. `run --help` lists each setting's flag, variable and default. |
| `cargo run -p app-service -- items add "Tea"` | A client: `items list [--status]`, `done`, `reopen`, `remove <id>`; `--json` prints one envelope. |
| `cargo run -p app-service -- openapi > crates/service/openapi.json` | Writes the document after an API change. |
| `bun run --cwd packages/openapi generate` | Writes `src/schema.gen.ts` from the document. |
| `bun run --cwd apps/console dev` | The page with reload on :5173, forwarding `/api` to a running daemon. |

## Rules

- One process owns the state. Clients never open the database. A daemon
  holds an exclusive lock on `<socket>.lock` while it runs: a second one
  exits, and a socket left by a crash is replaced, since the kernel frees
  its lock. `run --db` moves only the database; the socket's default
  ignores it, so the items commands find the socket without flags.
- Routes and their document are one thing: register a route with aide's
  `api_route` and type its body, query and responses, so the document
  cannot describe an API the code does not serve. A tested change to a
  route fails `openapi.json`'s test until the file is written again, then
  the console's drift test until `generate` runs, then its typecheck where
  the page uses what changed. The three steps are the contract.
- `codegen.ts` writes the `paths`, `components` and `operations` types
  openapi-fetch takes as plain text, for the JSON Schema aide and schemars
  emit here. A keyword it does not know fails `generate` instead of typing
  the value loosely; teach `typeOf` the keyword when the API needs it.
- Wire types live in `dto.rs`, not in `app-core`: the domain stays free of
  schemars and serde formats it does not need. Values cross into the
  domain through its parsers (`Title::parse`), so the daemon refuses what
  core refuses, with the same message.
- Errors are `{code, message}` with a fixed status per code: 422 INVALID,
  404 NOT_FOUND, 500 INTERNAL. The command line maps each code to its exit
  code; `--help` prints the table. Keep the numbers; agents branch on them.
- A schema change is a new file in `migrations/`, never an edit to one that
  shipped: databases in the field have run the old one.
- The page talks to the API through `src/api/client.ts` only, on its own
  origin, so the same build works behind the daemon and the dev proxy.
- Over TCP the daemon answers only a `Host` of `localhost`, `127.0.0.1`,
  `[::1]` or the listen address, with the listen port; any other, or none,
  gets 403 `FORBIDDEN_HOST`, so DNS rebinding reaches neither the API nor
  the page. The socket skips the check: no browser reaches it. A page
  served on another name (a LAN name under `--listen 0.0.0.0:8090`) needs
  that name configured: `run --allowed-host nas.local`, repeatable, or
  `__PROJECT_ENV___ALLOWED_HOSTS=nas.local,192.168.1.5`, each without the
  port (the listen port is added; on port 80, where browsers send no port,
  the bare name is accepted too). A name with a port is a USAGE error at
  start. The dev proxy sets `changeOrigin` for it.
- systemd: `Type=notify` units start dependants once the API answers;
  `WatchdogSec` restarts a hung daemon. Without systemd both are no-ops.
  Under the example unit the socket is `/run/__PROJECT__/__PROJECT__.sock`,
  mode 0770 (`UMask=0007`) in a 0750 directory, group `__PROJECT__-ctl`
  (`Group=`): members of that group run the clients without sudo, everyone
  else is refused. Create the group before the first start and add users
  to it (they log in again to pick it up):

  ```sh
  sudo groupadd --system __PROJECT__-ctl
  sudo usermod -aG __PROJECT__-ctl "$USER"
  ```

  The dynamic user is the unit's name; the group is named apart from it,
  since systemd refuses a dynamic user named like an existing static group.
  systemd also refuses either name past 31 characters, so a project name
  longer than 27 needs a shorter `Group=` in its unit. Clients pass
  `--socket` or set `__PROJECT_ENV___SOCKET`.
- A closed pipe on a client's stdout (`items list | head -1`) is the
  reader's choice: the exit code stays the outcome's and nothing is said.
  Any other failed write to stdout (a full disk) is INTERNAL, exit 1, with
  the error on stderr; `openapi` does the same.

## The example

Items end to end. `items add "Tea"` parses the title with core's parser
(USAGE before any request), sends `POST /api/items` over the socket, and the
daemon checks it again, stores it under an AUTOINCREMENT id and answers 201
with the item. `items done 1` twice answers `changed: false` the second
time, which the command line reports as an UNCHANGED warning with exit 0.
With no daemon, every client command exits 3 UNAVAILABLE with a hint to
start one. The page lists the same items with their counts, adds, marks
done or open and removes, refetching after each change so it shows what
the command line did too. `tests/daemon.rs` runs that whole path on the
built binary; `tests/api.rs` covers each route and error on an in-memory
database.

## Mistakes to avoid

- An axum `route` beside the aide ones: it serves but is missing from the
  document and the page's types.
- Editing `openapi.json` or `schema.gen.ts` by hand: the next generation
  drops it; change the Rust types and regenerate.
- Opening the database from a client command "just to read": two writers,
  and the API stops being the only contract.
- Blocking calls on the async workers: the store runs on the blocking pool
  (`AppState::blocking`).
- Hard-coding the daemon's address in the page: it would not work behind a
  different port or the dev proxy.
- A generator that needs the TypeScript compiler API (openapi-typescript,
  which needs TypeScript 5): the project is on TypeScript 7 only.

## Remove

Delete `crates/service`, `apps/console`, `packages/openapi`,
`test/conformance/rust-service-conformance.test.ts`, `apps/console` and
`packages/openapi` in `test/conformance/policy.json`, the `openapi.json` entry
in `biome.json`, the README's Service section and the Daemon, Socket and
Console lines in CONTEXT.md, and the `[workspace.dependencies]` lines no
other crate uses; then `cargo update -w` and `bun install`.
