// `run <action>`: one subcommand per contract action. Flags become the
// contract's Action (its zod schemas validate them); the run streams NDJSON
// events with --stream, then one summary object either way.
import { userInfo } from "node:os";
import {
  type ActionEvent,
  DeviceId,
  Holder,
  PAGE_HOLDER,
  Passes,
  type RunResult,
} from "@__PROJECT__/contract";
import { defineCommand } from "citty";
import { type CliContext, fakeArg } from "./context";
import { CliError, print } from "./outcome";
import { connect } from "./server";

const usage = (message: string) =>
  new CliError("USAGE", message, { hint: "run probe --help shows the usage" });

/** `value` parsed by `schema`, else a USAGE error naming `flag`. */
function parsed<T>(
  schema: {
    safeParse: (
      value: unknown,
    ) =>
      | { success: true; data: T }
      | { success: false; error: { issues: { message: string }[] } };
  },
  value: unknown,
  flag: string,
): T {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  throw usage(
    `${flag}: ${result.error.issues.map((issue) => issue.message).join("; ")}`,
  );
}

/** The --as name, or cli:<user>; never the page's own name. */
function holder(as: string | undefined): string {
  const name = parsed(Holder, as ?? `cli:${userInfo().username}`, "--as");
  if (name === PAGE_HOLDER)
    throw usage(`--as: "${PAGE_HOLDER}" is the page's own name`);
  return name;
}

const probe = (context: CliContext) =>
  defineCommand({
    meta: {
      name: "probe",
      description:
        "Read a device's payload --passes times and verify its checksum. Refused with BUSY while another action runs on the device (error.data.heldBy names who; retry later). Prints { ok, action, device, heldBy, result }; a failed probe exits 3 with that object as error.data. --stream prints each event (phase, progress, log, done) as a line first.",
    },
    args: {
      device: {
        type: "string",
        required: true,
        valueHint: "id",
        description: "The device (devices list: id)",
      },
      passes: {
        type: "string",
        default: "1",
        valueHint: "1-5",
        description: "How many times to read and verify the payload",
      },
      as: {
        type: "string",
        valueHint: "name",
        description: "Who the page shows as holder (default cli:<user>)",
      },
      stream: {
        type: "boolean",
        description: "Print each event as an NDJSON line first",
      },
      ...fakeArg,
    },
    run: async ({ args }) => {
      const device = parsed(DeviceId, args.device, "--device");
      const passes = parsed(Passes, Number(args.passes), "--passes");
      const heldBy = holder(args.as);
      const server = await connect(context.env(), args.fake === true);
      const events = await server.devices.run({
        device,
        action: { action: "probe", passes },
        heldBy,
      });
      let result: RunResult | null = null;
      for await (const event of events) {
        if (args.stream === true) print(event);
        if (event.type === "done") result = event.result;
      }
      return summary({ device, heldBy, result });
    },
  });

/** The final object, or ACTION_FAILED carrying it. */
function summary({
  device,
  heldBy,
  result,
}: {
  device: DeviceId;
  heldBy: string;
  result: Extract<ActionEvent, { type: "done" }>["result"] | null;
}) {
  if (result === null)
    throw new CliError("ERROR", "the run ended without a result");
  const body = { action: result.action, device, heldBy, result };
  if (result.ok) return { ok: true, ...body };
  throw new CliError("ACTION_FAILED", result.summary, { data: body });
}

export const run = (context: CliContext) =>
  defineCommand({
    meta: { name: "run", description: "Run an action on a device" },
    subCommands: { probe: probe(context) },
  });
