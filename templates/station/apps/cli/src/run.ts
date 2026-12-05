// `run <action>`: one command per contract action with only its own flags,
// each checked by the contract's schemas. Streams the run: NDJSON events with
// --stream, then one summary object either way.
import { userInfo } from "node:os";
import {
  type Action,
  type ActionEvent,
  DeviceId,
  Holder,
  PAGE_HOLDER,
  Passes,
} from "@__PROJECT__/contract";
import type { Env } from "@__PROJECT__/runtime/env";
import {
  buildCommand,
  buildRouteMap,
  type FlagParametersForType,
} from "@stricli/core";
import { z } from "zod";
import { CliError, print } from "./outcome";
import { connect } from "./server";
import {
  act,
  type Context,
  docs,
  GLOBAL,
  type Global,
  toggle,
  value,
} from "./stricli";

/** What every action shares: where its device comes from, its refusals and its output. */
const RULES = [
  "Take --device from `devices list`. The server refuses while another action",
  "runs on that device (BUSY; error.data.heldBy names the holder: retry later,",
  "never stop the server to take the device over). The page shows the run live",
  "as 'by <--as name>'. Without --stream it prints one object when the action",
  "ends: { ok, action, device, heldBy, result }; a failed action exits 3 with",
  "that object as error.data. With --stream each event (phase, progress, log,",
  "done) is a line first.",
].join("\n");

/** An action's help: what it does, then the rules every action shares. */
const actionDocs = (
  action: string,
  brief: string,
  about: string,
  examples: string[],
) =>
  docs(
    `run ${action}`,
    brief,
    about ? `${about}\n\n${RULES}` : RULES,
    examples,
  );

/** What every action takes: the device, who holds it, and --stream. */
interface DeviceFlags extends Global {
  device: DeviceId;
  as?: string;
  stream: boolean;
}

const deviceFlags: FlagParametersForType<DeviceFlags, Context> = {
  ...GLOBAL,
  device: value("id", DeviceId, "The device (devices list: id)"),
  as: {
    ...value(
      "name",
      Holder.refine(
        (as) => as !== PAGE_HOLDER,
        `1 to 64 characters, not "${PAGE_HOLDER}"`,
      ),
      "Who holds the device during the run, shown in BUSY and on the page (default cli:<user>)",
    ),
    optional: true,
  },
  stream: toggle("Print each event as an NDJSON line before the summary"),
};

/** Runs `action` on the device `flags` name and resolves its summary; a failed action is ACTION_FAILED. */
async function runAction(
  flags: DeviceFlags & { env: Env },
  action: Action,
): Promise<unknown> {
  const { device, stream } = flags;
  const heldBy = flags.as ?? `cli:${userInfo().username}`;
  const server = await connect(flags.env, flags.fake);
  let done: Extract<ActionEvent, { type: "done" }> | null = null;
  for await (const event of await server.devices.run({
    device,
    action,
    heldBy,
  })) {
    if (stream) print(event);
    if (event.type === "done") done = event;
  }
  if (!done) throw new CliError("ERROR", "the run ended without a result");
  const { result } = done;
  const summary = { action: action.action, device, heldBy, result };
  if (result.ok) return { ok: true, ...summary };
  throw new CliError("ACTION_FAILED", result.summary, { data: summary });
}

const probe = buildCommand({
  docs: actionDocs(
    "probe",
    "Read the device's payload --passes times and verify its checksum",
    "",
    [
      "--device dev-1 --fake",
      "--device dev-2 --passes 3 --as agent-7 --stream --fake",
    ],
  ),
  parameters: {
    flags: {
      ...deviceFlags,
      passes: {
        ...value(
          "1-5",
          z.coerce.number().pipe(Passes),
          "How many times to read and verify the payload",
        ),
        default: "1",
      },
    },
  },
  func: act<DeviceFlags & { passes: number }>(({ passes, ...flags }) =>
    runAction(flags, { action: "probe", passes }),
  ),
});

export const run = buildRouteMap({
  routes: { probe },
  docs: {
    brief: "Run one action on one device and print its result",
    fullDescription: RULES,
  },
});
