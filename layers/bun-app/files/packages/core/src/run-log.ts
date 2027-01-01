// The run log `<cache>/runs.jsonl`: one JSON line per finished action, append
// only, so a session leaves a record of what ran on which device, for whom and
// with what result. Nothing reads it back; the simulated source and the tests pass a temp
// cache, so they never write the real log.

import { appendFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import type { DeviceId, RunResult } from "@__PROJECT__/contract";

export const runLogPath = (cache: string) => join(cache, "runs.jsonl");

export type RunRecord = RunResult & { device: DeviceId; heldBy: string };

/** Appends `record`; a failed write is thrown for the caller to log. */
export async function appendRun(
  cache: string,
  record: RunRecord,
): Promise<void> {
  await mkdir(cache, { recursive: true });
  await appendFile(runLogPath(cache), `${JSON.stringify(record)}\n`);
}
