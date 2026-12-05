// The server file `<cache>/server.json`: the running server's lock and
// address. The server claims it once it listens and removes it on exit; the
// CLI reads it to find the server (or learns there is none) and checks the
// contract version before calling. One server per cache dir. A file whose
// process is gone, or whose address refuses connections (its PID reused after
// a crash), is stale: the next claim replaces it, and the CLI removes it
// rather than signalling that PID.

import {
  linkSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { z } from "zod";

export const ServerInfo = z.object({
  pid: z.number().int(),
  port: z.number().int(),
  /** The page and API base, e.g. "http://127.0.0.1:8089/". */
  url: z.string(),
  contractVersion: z.number().int(),
  /** Simulated devices (`--fake`), not the driver's. */
  fake: z.boolean(),
  /** ISO time the server started listening. */
  startedAt: z.string(),
});
export type ServerInfo = z.infer<typeof ServerInfo>;

export const serverFilePath = (cache: string) => join(cache, "server.json");

/** Whether process `pid` exists (EPERM: it does, owned by another user). */
export function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error instanceof Error && "code" in error && error.code === "EPERM";
  }
}

/** The file's server, or null when there is no file or it does not parse. */
function readInfo(path: string): ServerInfo | null {
  try {
    const parsed = ServerInfo.safeParse(JSON.parse(readFileSync(path, "utf8")));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** The server in the file at `path` while its process lives, else null. */
export function readServerFile(path: string): ServerInfo | null {
  const info = readInfo(path);
  return info && isAlive(info.pid) ? info : null;
}

/** Removes `path` if it still names `stale`, so a newer server's file survives. */
export function removeStaleServerFile(path: string, stale: ServerInfo): void {
  const now = readInfo(path);
  if (now?.pid === stale.pid && now.startedAt === stale.startedAt)
    rmSync(path, { force: true });
}

/**
 * Writes `info` to `path` unless another live server holds it; returns that
 * holder, or null once claimed. Linking a complete temp file creates the file
 * atomically, so a reader never sees it half written and two servers cannot
 * both claim it.
 */
export function claimServerFile(
  path: string,
  info: ServerInfo,
): ServerInfo | null {
  const temp = `${path}.${info.pid}.tmp`;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(temp, `${JSON.stringify(info)}\n`);
  try {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        linkSync(temp, path);
        return null;
      } catch (error) {
        if (
          !(
            error instanceof Error &&
            "code" in error &&
            error.code === "EEXIST"
          )
        )
          throw error;
      }
      const holder = readInfo(path);
      // `bun --watch` restarts the server in the same process, same PID.
      if (holder && holder.pid !== info.pid && isAlive(holder.pid))
        return holder;
      if (holder) removeStaleServerFile(path, holder);
      else rmSync(path, { force: true });
    }
    throw new Error(`could not claim ${path}`);
  } finally {
    rmSync(temp, { force: true });
  }
}

/** Removes `path` if process `pid` holds it. */
export function releaseServerFile(path: string, pid: number): void {
  if (readInfo(path)?.pid === pid) rmSync(path, { force: true });
}
