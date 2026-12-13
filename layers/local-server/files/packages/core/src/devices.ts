// The devices the server owns: which are attached (through the native seam),
// one action per device at a time with who holds it, the live events of each
// running action, and each device's last result since the server started.
// An action outlives the client that started it: it finishes, records its
// result and run-log line, and logs its start and end regardless.

import {
  type Action,
  type ActionEvent,
  type Device,
  DeviceId,
  type RunInfo,
  type RunResult,
} from "@__PROJECT__/contract";
import type { ServerLog } from "@__PROJECT__/runtime/server-log";
import type { Clock } from "./clock";
import { RunFeed } from "./feed";
import type { NativeApi } from "./native";
import { type Outcome, probe, type RunTools } from "./probe";
import { appendRun } from "./run-log";

/** One action to start: what, on which device, for whom. */
export type RunRequest = {
  readonly device: DeviceId;
  readonly action: Action;
  readonly heldBy: string;
};

/** Where an action records itself: the run log's cache and the server log. */
export type RunRecorders = { readonly cache: string; readonly log: ServerLog };

const message = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

/** The action's own work. */
function perform(tools: RunTools, request: RunRequest): Promise<Outcome> {
  const { action } = request;
  switch (action.action) {
    case "probe":
      return probe(tools, request.device, action.passes);
  }
}

export class Devices {
  readonly #native: NativeApi;
  readonly #clock: Clock;
  /** The action running on each busy device, and its events for followers. */
  readonly #running = new Map<DeviceId, { info: RunInfo; feed: RunFeed }>();
  readonly #last = new Map<DeviceId, RunResult>();

  constructor({ native, clock }: { native: NativeApi; clock: Clock }) {
    this.#native = native;
    this.#clock = clock;
  }

  /** The attached devices with their run and last result. */
  list(): Device[] {
    return this.#native.listDevices().map(({ id, label }) => {
      const device = DeviceId.parse(id);
      return {
        id: device,
        label,
        run: this.#running.get(device)?.info ?? null,
        last: this.#last.get(device) ?? null,
      };
    });
  }

  isAttached(device: DeviceId): boolean {
    return this.#native.listDevices().some(({ id }) => id === device);
  }

  /** The action running on `device`, or null when it is free. */
  runOn(device: DeviceId): RunInfo | null {
    return this.#running.get(device)?.info ?? null;
  }

  /** The events of the action running on `device`; none when it is free. */
  follow(device: DeviceId): AsyncGenerator<ActionEvent> {
    return this.#running.get(device)?.feed.read() ?? RunFeed.empty();
  }

  /**
   * Starts `request`, holding its device until it ends; the returned feed
   * streams its events. The caller checks the device is attached and free.
   */
  start(request: RunRequest, { cache, log }: RunRecorders): RunFeed {
    const { device, heldBy } = request;
    const action = request.action.action;
    const feed = new RunFeed();
    this.#running.set(device, {
      info: { action, heldBy, started: new Date().toISOString() },
      feed,
    });
    const name = `${action} on ${device}`;
    log.info(`action ${name} started by ${heldBy}`);
    const started = this.#clock.now();
    const emit = (event: ActionEvent) => {
      if (event.type === "phase") log.trace(`action ${name}: ${event.phase}`);
      feed.push(event);
    };
    const finish = async ({ ok, summary }: Outcome) => {
      const result = { action, ok, summary, at: new Date().toISOString() };
      await appendRun(cache, { ...result, device, heldBy }).catch(
        (error: unknown) => log.error(`run log not written: ${message(error)}`),
      );
      this.#last.set(device, result);
      // Free before `done`, so a client that saw it can start the next run.
      this.#running.delete(device);
      feed.push({ type: "done", result });
      feed.close();
      const seconds = ((this.#clock.now() - started) / 1000).toFixed(1);
      log.info(
        `action ${name} ended ${ok ? "passed" : "failed"} after ${seconds} s: ${summary}`,
      );
    };
    void perform({ native: this.#native, emit }, request)
      .catch((error: unknown) => ({ ok: false, summary: message(error) }))
      .then(finish);
    return feed;
  }
}
