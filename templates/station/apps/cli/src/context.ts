// What every command gets from main.ts: the env, loaded on first use so
// `--help` and usage errors work with a broken env.
import type { Env } from "@__PROJECT__/runtime/env";

export type CliContext = { env: () => Env };

/** The `--fake` flag of every command that connects to the server. */
export const fakeArg = {
  fake: {
    type: "boolean",
    description:
      "Use the fake server (simulated devices); without it the real one",
  },
} as const;
