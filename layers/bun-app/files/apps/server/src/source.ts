// Where the server's devices come from: always the simulated ones. Replace
// them here with a real driver (packages/core driver.ts), passing
// `env.__PROJECT_ENV___CACHE` as its cache so the run log is kept.

import { crc32 } from "node:zlib";
import type { Env } from "@__PROJECT__/runtime/env";
import { type Source, startFake } from "./fake";

export function openSource(env: Env): Promise<Source> {
  return startFake(env, { crc32 });
}
