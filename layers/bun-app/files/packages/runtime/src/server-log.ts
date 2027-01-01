// The server log `<cache>/server.log`: what the server did, kept whether or
// not a terminal watches. One line per event, `<ISO time> <level> <text>`:
// info (start, stop, each action's start and end), error (failed requests and
// writes) and, with __PROJECT_ENV___TRACE, trace (also echoed to stderr). Past
// LOG_MAX_BYTES the file moves to `server.log.1` (one backup), so it stays
// bounded. Writes are synchronous appends: a killed server leaves every line.

import {
  appendFileSync,
  closeSync,
  fstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  statSync,
} from "node:fs";
import { dirname, join } from "node:path";

export const LOG_MAX_BYTES = 4 * 1024 * 1024;

export type LogLevel = "info" | "error" | "trace";

export type ServerLog = {
  readonly path: string;
  info: (text: string) => void;
  error: (text: string) => void;
  /** Written only when trace is on. */
  trace: (text: string) => void;
};

export const serverLogPath = (cache: string) => join(cache, "server.log");
const backup = (path: string) => `${path}.1`;

/** The inode and size of `path`; a missing file is inode 0, size 0. */
function where(path: string): { ino: number; size: number } {
  try {
    const { ino, size } = statSync(path);
    return { ino, size };
  } catch {
    return { ino: 0, size: 0 };
  }
}

/** The log at `path`. A failed write goes to stderr, never to the caller. */
export function openServerLog({
  path,
  trace = false,
  maxBytes = LOG_MAX_BYTES,
}: {
  path: string;
  trace?: boolean;
  maxBytes?: number;
}): ServerLog {
  const write = (level: LogLevel, text: string) => {
    const line = `${new Date().toISOString()} ${level} ${text}\n`;
    try {
      mkdirSync(dirname(path), { recursive: true });
      const { size } = where(path);
      if (size > 0 && size + Buffer.byteLength(line) > maxBytes)
        renameSync(path, backup(path));
      appendFileSync(path, line);
    } catch (error) {
      process.stderr.write(
        `server log ${path} not written: ${String(error)}\n`,
      );
    }
  };
  return {
    path,
    info: (text) => write("info", text),
    error: (text) => write("error", text),
    trace: trace
      ? (text) => {
          process.stderr.write(`trace ${text}\n`);
          write("trace", text);
        }
      : () => undefined,
  };
}

/** A byte position in one log file, named by its inode (rotation changes it). */
export type LogPosition = { ino: number; offset: number };

const lines = (text: string) => text.split("\n").filter(Boolean);

/** The text of `path` and the position after it, through one descriptor. */
function readWhole(path: string): { text: string; end: LogPosition } {
  let fd: number;
  try {
    fd = openSync(path, "r");
  } catch {
    return { text: "", end: { ino: 0, offset: 0 } };
  }
  try {
    const { ino } = fstatSync(fd);
    const bytes = readFileSync(fd);
    return {
      text: bytes.toString("utf8"),
      end: { ino, offset: bytes.length },
    };
  } finally {
    closeSync(fd);
  }
}

/**
 * The last `count` lines of the log, reaching into its backup when the file
 * has fewer, and `end`, where they stop: following from `end` misses and
 * repeats nothing.
 */
export function readServerLog(
  path: string,
  count: number,
): { lines: string[]; end: LogPosition } {
  const { text, end } = readWhole(path);
  if (count <= 0) return { lines: [], end };
  const current = lines(text);
  const older =
    current.length < count ? lines(readWhole(backup(path)).text) : [];
  return { lines: [...older, ...current].slice(-count), end };
}

const slice = (path: string, from: number, to: number) =>
  Bun.file(path).slice(from, to).text();

/**
 * The text appended since `at`, and the position after it. When the file has
 * another inode the log was rotated: the rest of the old file (now the
 * backup, while it keeps `at`'s inode) comes first, then the new file.
 */
async function appended(
  path: string,
  at: LogPosition,
): Promise<{ text: string; at: LogPosition }> {
  const now = where(path);
  let text = "";
  let offset = at.offset;
  if (now.ino !== at.ino) {
    const old = where(backup(path));
    if (old.ino === at.ino && old.size > offset)
      text = await slice(backup(path), offset, old.size);
    offset = 0;
  } else if (now.size < offset) offset = 0;
  if (now.size > offset) text += await slice(path, offset, now.size);
  return { text, at: { ino: now.ino, offset: Math.max(offset, now.size) } };
}

/**
 * Calls `onLines` with each line appended to the log after `from` (default:
 * its end now), polling every `pollMs`, until `signal` aborts. Lines written
 * across one rotation between two polls all arrive, in order.
 */
export async function followServerLog(
  path: string,
  onLines: (lines: string[]) => void,
  {
    signal,
    from,
    pollMs = 250,
  }: { signal: AbortSignal; from?: LogPosition; pollMs?: number },
): Promise<void> {
  let at = from ?? readWhole(path).end;
  let partial = "";
  while (!signal.aborted) {
    // Each poll waits for the one before it, and reads in order.
    await Bun.sleep(pollMs);
    const next = await appended(path, at);
    at = next.at;
    const complete = (partial + next.text).split("\n");
    partial = complete.pop() ?? "";
    if (complete.length > 0) onLines(complete);
  }
}
