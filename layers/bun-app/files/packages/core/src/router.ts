// The API the server serves on /rpc: the contract implemented over Devices.
// Every call must come from a client of this contract version; the guard
// below refuses any other with SERVER_OUTDATED. Its dependencies arrive in
// each call's context from the server, which loaded the env: no module here
// reads the environment or holds state of its own.

import { implement } from "@orpc/server";
import { contract, contractMismatch } from "@__PROJECT__/contract";
import type { ServerLog } from "@__PROJECT__/runtime/server-log";
import type { Devices } from "./devices";

/** What the server passes every call. */
export type CoreContext = {
  /** The contract header the client sent, null when absent. */
  readonly contract: string | null;
  /** Where the run log goes (the env's cache; a temp dir for simulated devices). */
  readonly cache: string;
  readonly log: ServerLog;
  readonly devices: Devices;
};

const os = implement(contract)
  .$context<CoreContext>()
  .use(({ context, next, errors }) => {
    const mismatch = contractMismatch(context.contract);
    if (mismatch === null) return next();
    throw errors.SERVER_OUTDATED(mismatch);
  });

export const router = os.router({
  devices: {
    list: os.devices.list.handler(({ context }) => context.devices.list()),
    // Not a generator: a refusal must fail the call itself, before any event.
    run: os.devices.run.handler(({ input, errors, context }) => {
      const { device } = input;
      const { devices } = context;
      if (!devices.isAttached(device))
        throw errors.NO_DEVICE({
          message: `no device ${device} is attached`,
          data: { device },
        });
      const holder = devices.runOn(device);
      if (holder !== null)
        throw errors.BUSY({
          message: `${device} is running ${holder.action} for ${holder.heldBy}`,
          data: { device, heldBy: holder.heldBy, action: holder.action },
        });
      return devices.start(input, context).read();
    }),
    follow: os.devices.follow.handler(({ input, context }) =>
      context.devices.follow(input.device),
    ),
  },
});
