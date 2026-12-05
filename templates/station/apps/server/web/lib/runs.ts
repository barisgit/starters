// Each device's latest run on this page and its log, kept outside React so a
// run keeps streaming while another device is shown. A run another client
// (the CLI) started is followed into the same view.
import {
  type Action,
  type ActionEvent,
  type ActionName,
  type DeviceId,
  PAGE_HOLDER,
  type RunInfo,
} from "@__PROJECT__/contract";
import { showError, type Toasts } from "@__PROJECT__/ui/toast";
import { useSyncExternalStore } from "react";
import { type Api, errorText } from "./api";

/** One log line; `id` stays unique for the page's lifetime. */
export type LogLine = {
  id: number;
  kind: "mark" | "out" | "err";
  text: string;
};

export type Run = {
  action: ActionName;
  /** Who started it when another client did; null for this page. */
  heldBy: string | null;
  running: boolean;
  phase: string | null;
  progress: { done: number; total: number } | null;
  ok: boolean | null;
  summary: string | null;
};

export type Entry = { run: Run | null; log: LogLine[] };

const logLimit = 2000;
const empty: Entry = { run: null, log: [] };

export const clockTime = (date: Date) =>
  date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

/** One run to show: its action, who holds it, and how to open its events. */
type Shown = {
  device: DeviceId;
  action: ActionName;
  heldBy: string | null;
  open: () => Promise<AsyncIterable<ActionEvent>>;
};

export class Runs {
  readonly #api: Api;
  readonly #toasts: Toasts;
  readonly #entries = new Map<DeviceId, Entry>();
  readonly #listeners = new Set<() => void>();
  /** Runs followed already, so a poll that still lists one does not repeat it. */
  readonly #followed = new Set<string>();
  #nextLine = 0;

  constructor(api: Api, toasts: Toasts) {
    this.#api = api;
    this.#toasts = toasts;
  }

  readonly subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  entry(device: DeviceId | null): Entry {
    return device === null ? empty : (this.#entries.get(device) ?? empty);
  }

  /** Starts `action` on `device` for this page. */
  start(device: DeviceId, action: Action): Promise<void> {
    const { client } = this.#api;
    return this.#show({
      device,
      action: action.action,
      heldBy: null,
      open: () => client.devices.run({ device, action, heldBy: PAGE_HOLDER }),
    });
  }

  /** Shows `run`, which another client started on `device`, once. */
  follow(device: DeviceId, run: RunInfo): void {
    const key = `${device} ${run.started}`;
    if (this.#followed.has(key)) return;
    this.#followed.add(key);
    const { client } = this.#api;
    void this.#show({
      device,
      action: run.action,
      heldBy: run.heldBy,
      open: () => client.devices.follow({ device }),
    });
  }

  #update(device: DeviceId, change: (entry: Entry) => Entry) {
    this.#entries.set(device, change(this.entry(device)));
    for (const listener of this.#listeners) listener();
  }

  #append(device: DeviceId, kind: LogLine["kind"], text: string) {
    this.#nextLine += 1;
    const line = { id: this.#nextLine, kind, text };
    this.#update(device, (entry) => ({
      ...entry,
      log: [...entry.log, line].slice(-logLimit),
    }));
  }

  #patch(device: DeviceId, patch: Partial<Run>) {
    this.#update(device, (entry) =>
      entry.run ? { ...entry, run: { ...entry.run, ...patch } } : entry,
    );
  }

  #onEvent(device: DeviceId, event: ActionEvent) {
    if (event.type === "log") this.#append(device, "out", event.text);
    else if (event.type === "phase")
      this.#patch(device, { phase: event.phase });
    else if (event.type === "progress")
      this.#patch(device, {
        progress: { done: event.done, total: event.total },
      });
    else {
      const { ok, summary } = event.result;
      this.#append(device, ok ? "out" : "err", summary);
      this.#patch(device, { running: false, ok, summary });
    }
  }

  async #show({ device, action, heldBy, open }: Shown): Promise<void> {
    const before = this.entry(device);
    this.#update(device, (entry) => ({
      ...entry,
      run: {
        action,
        heldBy,
        running: true,
        phase: null,
        progress: null,
        ok: null,
        summary: null,
      },
    }));
    const by = heldBy === null ? "" : ` by ${heldBy}`;
    this.#append(device, "mark", `${action}${by}  ${clockTime(new Date())}`);
    let events = 0;
    try {
      for await (const event of await open()) {
        events += 1;
        this.#onEvent(device, event);
      }
      // A followed run that ended before the page asked leaves the view as it was.
      if (events === 0 && heldBy !== null) this.#update(device, () => before);
    } catch (error) {
      const { title, message } = errorText(error);
      if (heldBy === null)
        showError(this.#toasts, { title: `${action}: ${title}`, message });
      this.#append(device, "err", `${title}: ${message}`);
      this.#patch(device, { running: false, ok: false, summary: message });
    }
    const { orpc, queryClient } = this.#api;
    void queryClient.invalidateQueries({
      queryKey: orpc.devices.list.queryKey(),
    });
  }
}

/** `device`'s entry, rerendering when it changes. */
export function useEntry(runs: Runs, device: DeviceId | null): Entry {
  return useSyncExternalStore(runs.subscribe, () => runs.entry(device));
}
