// The server log: line format, trace only when on, rotation to one backup,
// reading the last lines and following new ones across a rotation.
import { afterAll, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  followServerLog,
  openServerLog,
  readServerLog,
  serverLogPath,
} from "./server-log";
import { removeTempDirs, tempDir } from "./temp-dirs";

afterAll(removeTempDirs);

const line = /^\d{4}-\d{2}-\d{2}T[\d:.]+Z (info|error|trace) /;
/** A line without its time: `<level> <text>`. */
const untimed = (text: string) => text.split(" ").slice(1).join(" ");
/** A line's text alone. */
const textOf = (text: string) => text.split(" ").slice(2).join(" ");

test("lines are `<ISO time> <level> <text>`; trace lines only with trace on", async () => {
  const path = serverLogPath(await tempDir("log-test"));
  const quiet = openServerLog({ path });
  quiet.info("start");
  quiet.trace("hidden");
  quiet.error("boom");
  openServerLog({ path, trace: true }).trace("phase Reading");
  const written = readFileSync(path, "utf8").trim().split("\n");
  for (const each of written) expect(each).toMatch(line);
  expect(written.map(untimed)).toEqual([
    "info start",
    "error boom",
    "trace phase Reading",
  ]);
});

test("past maxBytes the log moves to .1, and the last lines reach into it", async () => {
  const path = join(await tempDir("log-test"), "server.log");
  const log = openServerLog({ path, maxBytes: 200 });
  for (let i = 1; i <= 10; i++) log.info(`line ${i}`);
  expect(existsSync(`${path}.1`)).toBe(true);
  expect(readFileSync(path, "utf8").length).toBeLessThanOrEqual(200);
  const last = readServerLog(path, 10).lines.map(textOf);
  expect(last.at(-1)).toBe("line 10");
  expect(last).toEqual(
    last.toSorted((a, b) => Number(a.slice(5)) - Number(b.slice(5))),
  );
  expect(readServerLog(path, 2).lines.map(textOf)).toEqual([
    "line 9",
    "line 10",
  ]);
  expect(readServerLog(path, 0).lines).toEqual([]);
  expect(readServerLog(join(path, "missing"), 5).lines).toEqual([]);
});

test("following prints only new lines, across a rotation, until aborted", async () => {
  const path = join(await tempDir("log-test"), "server.log");
  const log = openServerLog({ path, maxBytes: 120 });
  log.info("before");
  const { end } = readServerLog(path, 1);
  // Written after the read and before following starts: still followed.
  log.info("between");
  const seen: string[] = [];
  const stop = new AbortController();
  const following = followServerLog(path, (lines) => seen.push(...lines), {
    signal: stop.signal,
    from: end,
    pollMs: 40,
  });
  await Bun.sleep(60);
  log.info("first");
  log.info("second, long enough to rotate the small log");
  expect(existsSync(`${path}.1`)).toBe(true);
  await Bun.sleep(100);
  stop.abort();
  await following;
  expect(seen.map(textOf)).toEqual([
    "between",
    "first",
    "second, long enough to rotate the small log",
  ]);
});
