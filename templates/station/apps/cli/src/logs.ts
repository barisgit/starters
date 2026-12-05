// `logs`: the server log as plain text lines, the one command that prints no
// JSON, so it reads like `tail` (`--follow` like `tail -f`, across rotation).
// It reads the file itself and works with no server running.
import {
  followServerLog,
  readServerLog,
  serverLogPath,
} from "@__PROJECT__/runtime/server-log";
import { defineCommand } from "citty";
import { z } from "zod";
import type { CliContext } from "./context";
import { CliError } from "./outcome";

const Lines = z.coerce.number().int().min(0);

export const logs = (context: CliContext) =>
  defineCommand({
    meta: {
      name: "logs",
      description:
        "The server log's last lines as text, `<ISO time> <level> <text>`: info (start, stop, each action's start and end with its result), error (failed requests, crashes), trace (with __PROJECT_ENV___TRACE=1: action phases). Reaches into the rotated server.log.1. Needs no server; a failure is the usual JSON error.",
    },
    args: {
      lines: {
        type: "string",
        alias: "n",
        default: "50",
        valueHint: "n",
        description: "How many lines",
      },
      follow: {
        type: "boolean",
        alias: "f",
        description: "Keep printing new lines until Ctrl-C",
      },
    },
    run: async ({ args }) => {
      const count = Lines.safeParse(args.lines);
      if (!count.success)
        throw new CliError(
          "USAGE",
          `--lines: expected a whole number, got '${args.lines}'`,
          {
            hint: "logs --help shows the usage",
          },
        );
      const path = serverLogPath(context.env().__PROJECT_ENV___CACHE);
      const write = (batch: string[]) => {
        if (batch.length > 0) process.stdout.write(`${batch.join("\n")}\n`);
      };
      const { lines, end } = readServerLog(path, count.data);
      write(lines);
      if (args.follow === true) {
        const stop = new AbortController();
        process.once("SIGINT", () => stop.abort());
        // From where the read stopped: a line written in between is neither lost nor repeated.
        await followServerLog(path, write, { signal: stop.signal, from: end });
      }
      return undefined;
    },
  });
