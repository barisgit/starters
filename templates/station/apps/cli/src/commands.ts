// The command tree: one stricli command per command, with its flags, help
// and examples, and its handler. Handlers call the server and shape the JSON;
// behaviour stays in the server. The root's description carries what
// stricli's help has no place for: the global flag and the exit codes.
import { CONTRACT_VERSION } from "@__PROJECT__/contract";
import type { ServerInfo } from "@__PROJECT__/runtime/server-file";
import { buildCommand, buildRouteMap } from "@stricli/core";
import { logs } from "./logs";
import { CliError, exits, toCliError } from "./outcome";
import { run } from "./run";
import {
  checkMode,
  client,
  connect,
  ensureServer,
  liveServer,
  stopServer,
} from "./server";
import {
  act,
  type Context,
  docs,
  GLOBAL,
  GLOBAL_NO_MODE,
  type Global,
  PROGRAM,
  toggle,
} from "./stricli";

const devicesList = buildCommand({
  docs: docs(
    "devices list",
    "The attached devices, with the action running on each",
    "Every attached device: id, label, run (the action running now and who holds it, or null when free) and last (the last result since the server started, or null).",
    ["", "--fake"],
  ),
  parameters: { flags: GLOBAL },
  func: act<Global>(async ({ env, fake }) => ({
    ok: true,
    devices: await (await connect(env, fake)).devices.list(),
  })),
});

const serverStart = buildCommand({
  docs: docs(
    "server start",
    "Start the server in the background unless one runs",
    "Prints the server: pid, port, url (the page), contractVersion, fake, startedAt. Every other command starts it too when needed.",
    ["--fake"],
  ),
  parameters: { flags: GLOBAL },
  func: act<Global>(async ({ env, fake }) => ({
    ok: true,
    running: true,
    ...(await ensureServer(env, fake)),
  })),
});

const serverStatus = buildCommand({
  docs: docs(
    "server status",
    "The running server from its server file, if any; never starts one",
    "Reads <cache>/server.json: running, pid, port, url (the page), contractVersion, fake, startedAt. compatible is false when this CLI speaks another contract version. A file whose process is gone or whose address refuses is stale: running is false (and the file is removed).",
    [""],
  ),
  parameters: { flags: GLOBAL_NO_MODE },
  func: act<Global>(async ({ env }) => {
    const info = await liveServer(env);
    return info
      ? {
          ok: true,
          running: true,
          ...info,
          compatible: info.contractVersion === CONTRACT_VERSION,
        }
      : { ok: true, running: false };
  }),
});

/** The device an action runs on, as a BUSY refusal; null when all are free. */
async function heldDevice(info: ServerInfo): Promise<CliError | null> {
  const list = await client(info)
    .devices.list()
    .catch((error: unknown) => {
      const failure = toCliError(error);
      throw new CliError(failure.code, failure.message, {
        data: failure.data,
        hint: "its actions cannot be listed; stop it with --force once none runs",
      });
    });
  const held = list.find((device) => device.run !== null);
  return held?.run
    ? new CliError(
        "BUSY",
        `${held.id} is running ${held.run.action} for ${held.run.heldBy}`,
        {
          data: {
            device: held.id,
            heldBy: held.run.heldBy,
            action: held.run.action,
          },
          hint: "wait for it to end",
        },
      )
    : null;
}

const serverStop = buildCommand({
  docs: docs(
    "server stop",
    "Stop the running server; refused while an action runs",
    "Stops the server named by the server file and waits for it to exit. Like every command it is refused (SERVER_MODE) for a server of the other mode: --fake stops only a fake server, and without it only a real one. While an action runs it refuses with BUSY, since stopping would cut the action short; --force skips that check, which a server of another contract version needs (this CLI cannot list its actions). A stale file is removed, and no process is signalled.",
    ["--fake", "", "--force"],
  ),
  parameters: {
    flags: {
      ...GLOBAL,
      force: toggle("Stop without checking for running actions"),
    },
  },
  func: act<Global & { force: boolean }>(async ({ env, fake, force }) => {
    const info = await liveServer(env);
    if (!info) return { ok: true, stopped: false, running: false };
    checkMode(info, fake);
    const busy = force ? null : await heldDevice(info);
    if (busy) throw busy;
    if (!(await stopServer(info)))
      throw new CliError("ERROR", `the server (pid ${info.pid}) did not exit`);
    return { ok: true, stopped: true, pid: info.pid };
  }),
});

const exitCodes = Object.entries(exits).map(
  ([code, { exit, means }]) =>
    `  ${String(exit).padStart(2)}  ${code.padEnd(18)}  ${means}`,
);

export const root = buildRouteMap<string, Context>({
  routes: {
    devices: buildRouteMap({
      routes: { list: devicesList },
      docs: { brief: "The attached devices" },
    }),
    run,
    server: buildRouteMap({
      routes: {
        start: serverStart,
        status: serverStatus,
        stop: serverStop,
      },
      docs: { brief: "The background server: start, status, stop" },
    }),
    logs,
  },
  docs: {
    brief: "__PROJECT__ CLI, for agents and scripts",
    fullDescription: [
      "__PROJECT__ CLI, for agents and scripts: a client of the __PROJECT__ server, which",
      "it starts in the background when none runs (the page then shows at the",
      "server's URL). Every command prints one JSON object on stdout ({ ok,",
      "...payload } or { ok: false, error: { code, message, data?, hint? } });",
      "run --stream prints NDJSON events first, and logs prints the server log's",
      "text lines instead. Diagnostics go to stderr. Flags go after the command.",
      "",
      "Every command takes --fake (use or start the fake server, with simulated",
      "devices). <command> --help has its flags and examples.",
      "",
      "Exit codes (error.code):",
      ...exitCodes,
      "",
      "Examples:",
      `  ${PROGRAM} devices list --fake`,
      `  ${PROGRAM} run probe --device dev-1 --fake`,
      `  ${PROGRAM} run probe --help`,
    ].join("\n"),
  },
});
