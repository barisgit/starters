// The command tree: one citty command per command, whose args and meta drive
// parsing and --help. Commands parse flags, call the server and shape the
// JSON; behaviour stays in the server.
import { CONTRACT_VERSION } from "@__PROJECT__/contract";
import type { ServerInfo } from "@__PROJECT__/runtime/server-file";
import { defineCommand } from "citty";
import { type CliContext, fakeArg } from "./context";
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

const devices = (context: CliContext) =>
  defineCommand({
    meta: { name: "devices", description: "The attached devices" },
    subCommands: {
      list: defineCommand({
        meta: {
          name: "list",
          description:
            "Every attached device: id, label, run (the action running now and who holds it, or null when free) and last (the last result since the server started, or null).",
        },
        args: { ...fakeArg },
        run: async ({ args }) => ({
          ok: true,
          devices: await (
            await connect(context.env(), args.fake === true)
          ).devices.list(),
        }),
      }),
    },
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

const server = (context: CliContext) =>
  defineCommand({
    meta: {
      name: "server",
      description: "The background server the CLI talks to",
    },
    subCommands: {
      start: defineCommand({
        meta: {
          name: "start",
          description:
            "Start the server in the background unless one runs, and print it: pid, port, url (the page), contractVersion, fake, startedAt. Every other command starts it too when needed.",
        },
        args: { ...fakeArg },
        run: async ({ args }) => ({
          ok: true,
          running: true,
          ...(await ensureServer(context.env(), args.fake === true)),
        }),
      }),
      status: defineCommand({
        meta: {
          name: "status",
          description:
            "The running server from its server file, if any; never starts one. compatible is false when it speaks another contract version than this CLI.",
        },
        run: async () => {
          const info = await liveServer(context.env());
          return info
            ? {
                ok: true,
                running: true,
                ...info,
                compatible: info.contractVersion === CONTRACT_VERSION,
              }
            : { ok: true, running: false };
        },
      }),
      stop: defineCommand({
        meta: {
          name: "stop",
          description:
            "Stop the running server of this mode and wait for it to exit. Refused with BUSY while an action runs; --force skips that check (needed for a server of another contract version). A stale server file is removed and no process signalled.",
        },
        args: {
          force: {
            type: "boolean",
            description: "Stop without checking for running actions",
          },
          ...fakeArg,
        },
        run: async ({ args }) => {
          const info = await liveServer(context.env());
          if (!info) return { ok: true, stopped: false, running: false };
          checkMode(info, args.fake === true);
          const busy = args.force === true ? null : await heldDevice(info);
          if (busy) throw busy;
          if (!(await stopServer(info)))
            throw new CliError(
              "ERROR",
              `the server (pid ${info.pid}) did not exit`,
            );
          return { ok: true, stopped: true, pid: info.pid };
        },
      }),
    },
  });

/** The exit code table, for the top-level help. */
export const exitTable = Object.entries(exits)
  .map(
    ([code, { exit, means }]) =>
      `  ${String(exit).padStart(2)}  ${code.padEnd(18)} ${means}`,
  )
  .join("\n");

export const cli = (context: CliContext) =>
  defineCommand({
    meta: {
      name: "__PROJECT__",
      description:
        "Agent CLI for the __PROJECT__ server. Prints one JSON object per call (logs prints text); the exit code says how it ended.",
    },
    subCommands: {
      devices: devices(context),
      run: run(context),
      server: server(context),
      logs: logs(context),
    },
  });
