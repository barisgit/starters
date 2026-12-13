// The domain contract between the server and its clients (the page and the
// CLI): devices, the actions run on them and their live events. Each
// procedure starts from base.ts's `procedure` and adds its own errors. The
// server implements it (packages/core) and clients call it through the oRPC
// client, so a change here is a compile error on whichever side is stale.

import { eventIterator } from "@orpc/contract";
import { z } from "zod";
import { type BaseErrorCode, procedure } from "./base";

export * from "./base";

/** A device's id as its driver names it, e.g. "dev-1". */
export const DeviceId = z
  .string()
  .regex(/^[a-z0-9][a-z0-9-]{0,63}$/, "lower-case letters, digits and dashes")
  .brand<"DeviceId">();
export type DeviceId = z.infer<typeof DeviceId>;

/** Who started a run: PAGE_HOLDER for the page, else the CLI's `--as` name. */
export const Holder = z.string().min(1).max(64);
/** The page's own holder name; the page follows every other holder's runs. */
export const PAGE_HOLDER = "page";

/** How many times a probe reads the payload; every pass must match. */
export const Passes = z.number().int().min(1).max(5);

/**
 * The actions a device can run, each with its own input. A new action is one
 * more member here, one more case in packages/core's `perform` and one more
 * `run` subcommand in the CLI.
 */
export const Action = z.discriminatedUnion("action", [
  /** Read the device's payload PASSES times and verify its CRC-32 each time. */
  z.object({ action: z.literal("probe"), passes: Passes.default(1) }),
]);
export type Action = z.infer<typeof Action>;
export type ActionName = Action["action"];
export const ActionName = z.enum(["probe"] as const satisfies ActionName[]);
/** Fails to compile when an action is missing from ActionName. */
type Holds<T extends true> = T;
export type EveryActionNamed = Holds<
  ActionName extends z.infer<typeof ActionName> ? true : false
>;

/** An action running on a device: which, started by whom and when (ISO). */
export const RunInfo = z.object({
  action: ActionName,
  heldBy: Holder,
  started: z.string(),
});
export type RunInfo = z.infer<typeof RunInfo>;

/** What a device's last finished action found. */
export const RunResult = z.object({
  action: ActionName,
  ok: z.boolean(),
  /** One line a person reads: what passed, or why it failed. */
  summary: z.string(),
  /** ISO time it ended. */
  at: z.string(),
});
export type RunResult = z.infer<typeof RunResult>;

export const Device = z.object({
  id: DeviceId,
  label: z.string(),
  /** The action running now, or null when the device is free. */
  run: RunInfo.nullable(),
  /** The last action that finished since the server started, or null. */
  last: RunResult.nullable(),
});
export type Device = z.infer<typeof Device>;

/** Streamed while an action runs; the stream ends after exactly one `done`. */
export const ActionEvent = z.discriminatedUnion("type", [
  z.object({ type: z.literal("phase"), phase: z.string() }),
  z.object({
    type: z.literal("progress"),
    done: z.number().int(),
    total: z.number().int(),
  }),
  z.object({ type: z.literal("log"), text: z.string() }),
  z.object({ type: z.literal("done"), result: RunResult }),
]);
export type ActionEvent = z.infer<typeof ActionEvent>;

/**
 * Why devices.run refuses before it touches the device. Each carries the data
 * a client needs, so the page and the CLI act on it without parsing text.
 */
export const runErrors = {
  /** No device with this id is attached now. */
  NO_DEVICE: { status: 404, data: z.object({ device: DeviceId }) },
  /** Another action runs on this device, started by `heldBy`. */
  BUSY: {
    status: 409,
    data: z.object({ device: DeviceId, heldBy: Holder, action: ActionName }),
  },
} as const;
/** Every error code a procedure can raise: the base ones and each's own. */
export type ErrorCode = BaseErrorCode | keyof typeof runErrors;

export const contract = {
  devices: {
    /** The attached devices with their run; cheap enough to poll every second. */
    list: procedure.output(z.array(Device)),
    /** Run one action on one device for `heldBy`; refusals are `runErrors`. */
    run: procedure
      .errors(runErrors)
      .input(z.object({ device: DeviceId, action: Action, heldBy: Holder }))
      .output(eventIterator(ActionEvent)),
    /**
     * The events of the action running on `device` from its start, live until
     * its `done`; ends at once when the device is free. Lets the page show a
     * run another client started.
     */
    follow: procedure
      .input(z.object({ device: DeviceId }))
      .output(eventIterator(ActionEvent)),
  },
};
export type Contract = typeof contract;
