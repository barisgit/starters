// Temp folders for the tests and the simulated devices, named
// `__PROJECT__-<what>-<pid>-<random>`. `bun test` emits no exit event when its
// tests end, so a test file calls removeTempDirs in afterAll; a process that
// exits (the fake server) removes them on exit. A killed process removes
// nothing, so the first tempDir of a process removes the folders of processes
// that are gone.

import { readdirSync, rmSync } from "node:fs";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isAlive } from "./server-file";

const ours = /^__PROJECT__-[a-z-]+-(\d+)-\w{6}$/;
const made = new Set<string>();
let started = false;

/** Removes every folder tempDir made in this process. */
export function removeTempDirs(): void {
  for (const dir of made) rmSync(dir, { recursive: true, force: true });
  made.clear();
}

/** Removes the folders left by processes that no longer run. */
function removeOrphans(): void {
  for (const name of readdirSync(tmpdir())) {
    const pid = Number(ours.exec(name)?.[1] ?? 0);
    if (pid > 0 && pid !== process.pid && !isAlive(pid))
      rmSync(join(tmpdir(), name), { recursive: true, force: true });
  }
}

/** A new folder for `what` (lower-case words and dashes) in the OS temp dir. */
export async function tempDir(what: string): Promise<string> {
  if (!started) {
    started = true;
    removeOrphans();
    process.once("exit", removeTempDirs);
  }
  const dir = await mkdtemp(join(tmpdir(), `__PROJECT__-${what}-${process.pid}-`));
  made.add(dir);
  return dir;
}
