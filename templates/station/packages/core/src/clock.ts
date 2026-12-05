// Time for device delays and run durations. The server passes the real clock;
// tests pass a virtual one, so timed paths take no real time and do not
// depend on machine load. This is the clock's only swap point.

export type Clock = {
  now: () => number;
  sleep: (ms: number) => Promise<void>;
};

export const realClock: Clock = {
  now: () => Date.now(),
  sleep: (ms) => Bun.sleep(ms),
};

/**
 * A clock whose sleeps advance its time and return after one turn of the
 * event loop: a run still yields between steps, so other calls interleave
 * with it as they would in real time.
 */
export function virtualClock(start = 0): Clock {
  let time = start;
  return {
    now: () => time,
    sleep: (ms) => {
      time += ms;
      return Bun.sleep(0);
    },
  };
}
