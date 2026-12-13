// `logs`: the server log as plain text lines, the one command that prints no
// JSON, so it reads like `tail` (`--follow` like `tail -f`, across rotation).
// It reads the file itself and works with no server running; one log per
// cache serves both modes, so `--fake` changes nothing.
import {
  followServerLog,
  readServerLog,
  serverLogPath,
} from "@__PROJECT__/runtime/server-log";
import { buildCommand } from "@stricli/core";
import { z } from "zod";
import { act, docs, GLOBAL_NO_MODE, type Global, toggle, value } from "./stricli";

export const logs = buildCommand({
  docs: docs(
    "logs",
    "The server log's last lines as text (--follow: then new ones until Ctrl-C)",
    [
      "Prints the last --lines lines (default 50) of <cache>/server.log as plain",
      "text, not JSON: `<ISO time> <level> <text>`, level info (start, stop, each",
      "action's start and end with its result), error (failed requests, crashes)",
      "or trace (with __PROJECT_ENV___TRACE=1: action phases). Past its size limit the",
      "server moves the log to server.log.1 (one backup), which --lines reaches",
      "into. Needs no server. A failure is the usual JSON error object.",
    ].join("\n"),
    ["", "--lines 200", "-f"],
  ),
  parameters: {
    flags: {
      ...GLOBAL_NO_MODE,
      lines: {
        ...value("n", z.coerce.number().int().min(0), "How many lines"),
        default: "50",
      },
      follow: toggle("Keep printing new lines until Ctrl-C"),
    },
    aliases: { n: "lines", f: "follow" },
  },
  func: act<Global & { lines: number; follow: boolean }>(
    async ({ env, lines: count, follow }) => {
      const path = serverLogPath(env.__PROJECT_ENV___CACHE);
      const write = (batch: string[]) => {
        if (batch.length > 0) process.stdout.write(`${batch.join("\n")}\n`);
      };
      const { lines, end } = readServerLog(path, count);
      write(lines);
      if (follow) {
        const stop = new AbortController();
        process.once("SIGINT", () => stop.abort());
        // From where the read stopped: a line written in between is neither lost nor repeated.
        await followServerLog(path, write, { signal: stop.signal, from: end });
      }
      return undefined;
    },
  ),
});
