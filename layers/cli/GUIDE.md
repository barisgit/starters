# Agent CLI: stricli, JSON output, fixed exit codes

A command-line client of the local server for agents and scripts: stricli
parses the command line, every command prints one JSON object and exits with a
code to branch on. It starts the server in the background when none runs.

## Layout

```text
apps/cli/src/main.ts       composition root: resolve target, run stricli, print outcome, set exit code
apps/cli/src/commands.ts   command tree (devices list, run, server start|status|stop, logs), root help
apps/cli/src/run.ts        `run <action>`: one subcommand per contract action; streaming
apps/cli/src/logs.ts       `logs`: the server log as text (the one non-JSON command)
apps/cli/src/stricli.ts    glue: Context, `act`, flag builders `value` and `toggle`, `docs`, GLOBAL flags
apps/cli/src/outcome.ts    CliError, the exits table, error mapping, JSON printing
apps/cli/src/server.ts     find, start, stop the server; oRPC client with the contract header
```

## Commands

| Command | What it does |
|---|---|
| `bun run cli --help` | Commands, global flag and the exit-code table. |
| `bun run cli devices list [--fake]` | Devices with their run and last result. |
| `bun run cli run probe --device <id> [--passes n] [--as name] [--stream] [--fake]` | Run an action; `--stream` prints NDJSON events first. |
| `bun run cli server start\|status\|stop [--force]` | Manage the background server. |
| `bun run cli logs [-n lines] [-f]` | Server log text, like `tail`. |

Flags go after the command. For an agent: parse stdout as JSON, branch on the
exit code (`error.code`), never on the message. On BUSY wait and retry; never
stop the server to take a device over.

## Rules

- stricli, because it refuses unknown flags and extra arguments. `main.ts`
  turns what stricli accepts but the CLI must not (a boolean flag given a
  value like `--fake=0`, a group named alone, an unknown word) into USAGE, exit
  2, with a hint. Reason: an agent that mistypes must fail loudly.
- A command's function is `act(handler)`: it stores the returned JSON, or the
  thrown error, on the context, because stricli functions return only void.
  `main.ts` prints it. A handler returns the payload and throws `CliError`; it
  never prints or exits (`logs` and `--stream` print through `print`/stdout
  themselves).
- stdout is one JSON object `{ ok: true, ...payload }` or
  `{ ok: false, error: { code, message, data?, hint? } }`. Diagnostics go to
  stderr. `--stream` prints events as NDJSON lines before the summary.
- Exit codes are the table `exits` in `outcome.ts`, typed over every code the
  contract declares (`Record<Code, ...>`): a new contract error does not
  compile until it has an exit code. Keep the numbers; agents branch on them.
  `toCliError` maps contract errors to their code, lost sockets to
  SERVER_UNAVAILABLE and anything else to ERROR (a bug).
- The CLI imports only the contract and runtime and talks HTTP to the server
  (`cli-conformance.test.ts`). It sends the contract header; a server of
  another version is SERVER_OUTDATED.
- Flag values are checked by the contract's own schemas through `value(...)`
  (`DeviceId`, `Passes`, `Holder`), so CLI and API accept the same inputs.
- `--fake` is on every command (`GLOBAL`; `GLOBAL_NO_MODE` where the mode is
  irrelevant): a server of the other mode is SERVER_MODE, never silently used.
- The env loads lazily in `main.ts`, so `--help` works with a broken env and a
  bad variable is USAGE, before any server starts.
- Help is the interface: each command's `docs(...)` carries a brief, what it
  prints and examples; the root help carries the exit codes. Update them with
  the behaviour.
- `apps/cli` alone sets `skipLibCheck` (its tsconfig comment: stricli's typings
  break `exactOptionalPropertyTypes`); its own code stays fully checked.

## The example: `run probe`

1. `run.ts` builds `probe` with `deviceFlags` (`--device`, `--as`, `--stream`,
   `--fake`) plus its own `--passes`, validated by `DeviceId`, `Holder`
   (not `page`, reserved for the page) and `Passes`.
2. `act` calls `runAction`: `connect` (`server.ts`) finds the server through
   the server file or starts it detached, then `devices.run` streams events.
   The holder defaults to `cli:<user>`.
3. Without `--stream` one object `{ ok, action, device, heldBy, result }`
   prints at the end. A failed action throws `CliError("ACTION_FAILED")` with
   that object as `data`: exit 3.
4. Refusals come back as contract errors: BUSY (exit 11, `data.heldBy`),
   NO_DEVICE (10), SERVER_OUTDATED (5); `outcome.ts` maps them.
5. `commands.ts` registers `run` in the tree; `main.ts` turns the outcome into
   stdout and the exit code.
6. Tests: `cli.test.ts` drives the real CLI against `apps/server --fake` on a
   free port and temp cache (server file lifecycle, BUSY, stream, logs,
   SERVER_MODE, SERVER_OUTDATED, lost server, every exit code);
   `outcome.test.ts` pins the exit table and error mapping.

Add an action to the CLI: a `buildCommand` in `run.ts` beside `probe`, with its
own flags checked by the contract's schemas, calling `runAction`; add it to
`run`'s `routes`; extend `cli.test.ts`.

## Mistakes to avoid

- Printing from a handler with `console` or `process.stdout` outside
  `print`: it breaks the one-object contract.
- Changing an exit number or reusing one: agents branch on them. Add a code to
  `exits` instead.
- A flag typed by hand instead of `value(placeholder, contractSchema, brief)`.
- A command that starts the server but ignores `--fake`, or one that cuts a
  run short by stopping the server (`server stop` refuses with BUSY; `--force`
  is for outdated servers only).
- Importing `core`, `native` or the server's sources from the CLI.
- A hand-written boolean flag: `toggle` disables `--no-<flag>`, and
  `main.ts` already refuses `--flag=value` on booleans; keep both.
- Parsing the message text in tests or agents; assert `error.code` and `data`.

## Remove

Delete `apps/cli` and `test/conformance/cli-conformance.test.ts`. Undo the
merges: the `cli` script in `package.json` and the `apps/cli` entry in
`test/conformance/policy.json`. Remove the README section "Agent CLI". Nothing
else depends on it; the server and page work alone.
