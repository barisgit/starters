// The events of one running action, kept from its start so every reader gets
// all of them in order: the client that started it and any that follow it
// later (the page showing a run another client started).

import type { ActionEvent } from "@__PROJECT__/contract";

export class RunFeed {
  readonly #events: ActionEvent[] = [];
  readonly #waiting = new Set<() => void>();
  #closed = false;

  /** A reader with no events, for a device with no action running. */
  static empty(): AsyncGenerator<ActionEvent> {
    const feed = new RunFeed();
    feed.close();
    return feed.read();
  }

  push(event: ActionEvent): void {
    this.#events.push(event);
    this.#wakeAll();
  }

  /** No more events; readers end after the ones already pushed. */
  close(): void {
    this.#closed = true;
    this.#wakeAll();
  }

  /** Every event from the first, then live ones until `close`. */
  async *read(): AsyncGenerator<ActionEvent> {
    let next = 0;
    while (true) {
      const event = this.#events[next];
      if (event !== undefined) {
        next += 1;
        yield event;
      } else if (this.#closed) return;
      else await new Promise<void>((wake) => this.#waiting.add(wake));
    }
  }

  #wakeAll(): void {
    for (const wake of this.#waiting) wake();
    this.#waiting.clear();
  }
}
