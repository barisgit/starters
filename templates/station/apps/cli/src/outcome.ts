// What the CLI prints and how it exits: one JSON object on stdout per call,
// `ok` with the payload or an `error` { code, message, data?, hint? }, and a
// stable exit code per error code. `exits` is the table the help and
// AGENTS.md show; an agent branches on the code, never on the message.
import { ORPCError } from "@orpc/client";
import type { ErrorCode } from "@__PROJECT__/contract";

/** The CLI's own outcomes, beside the contract's error codes. */
type CliCode =
  | "OK"
  | "ERROR"
  | "USAGE"
  | "ACTION_FAILED"
  | "SERVER_UNAVAILABLE"
  | "SERVER_MODE";
export type Code = CliCode | ErrorCode;

/** Exit code per outcome and what it means. Keep the numbers: agents branch on them. */
export const exits: Record<Code, { exit: number; means: string }> = {
  OK: { exit: 0, means: "done; for run, the action passed" },
  ERROR: {
    exit: 1,
    means: "unexpected failure (a bug)",
  },
  USAGE: { exit: 2, means: "bad command, flags or env; nothing was sent" },
  ACTION_FAILED: {
    exit: 3,
    means: "the action ran and failed; error.data has its result",
  },
  SERVER_UNAVAILABLE: {
    exit: 4,
    means: "no server could be started or reached, or it went away mid-call",
  },
  SERVER_OUTDATED: {
    exit: 5,
    means: "the server speaks another contract version; restart it",
  },
  SERVER_MODE: {
    exit: 6,
    means: "--fake given and a real server runs, or the reverse",
  },
  NO_DEVICE: { exit: 10, means: "no device with that id is attached" },
  BUSY: {
    exit: 11,
    means: "an action runs on that device; error.data.heldBy names who",
  },
};

/** A failure the CLI reports as `error`; its code picks the exit code. */
export class CliError extends Error {
  readonly code: Code;
  readonly data: unknown;
  readonly hint: string | undefined;

  constructor(
    code: Code,
    message: string,
    extra: { data?: unknown; hint?: string } = {},
  ) {
    super(message);
    this.code = code;
    this.data = extra.data;
    this.hint = extra.hint;
  }
}

const isCode = (code: string): code is Code => Object.hasOwn(exits, code);

/**
 * The socket errors Bun's fetch throws when the server is gone, by `code`:
 * refused before the call, or reset during it (the server stopped or
 * restarted, also mid-stream). Other errors stay ERROR, so bugs keep exit 1.
 */
const lostServer = new Map([
  [
    "ECONNREFUSED",
    {
      message: "the server does not answer",
      hint: "server status names its pid; rerun once it answers or is gone",
    },
  ],
  [
    "ECONNRESET",
    {
      message:
        "the server closed the connection mid-call (it stopped or restarted)",
      hint: "logs show how far the call got; a rerun reaches the restarted server or starts one",
    },
  ],
]);

/** `error` as SERVER_UNAVAILABLE when it is one of the `lostServer` errors, else null. */
function lostServerError(error: unknown): CliError | null {
  if (!(error instanceof Error && "code" in error)) return null;
  const lost =
    typeof error.code === "string" ? lostServer.get(error.code) : undefined;
  if (!lost) return null;
  return new CliError(
    "SERVER_UNAVAILABLE",
    `${lost.message}: ${error.message}`,
    { hint: lost.hint },
  );
}

/**
 * Any thrown value as a CliError: contract errors keep their code, a server
 * that refuses or drops the connection is SERVER_UNAVAILABLE, anything else
 * is ERROR.
 */
export function toCliError(error: unknown): CliError {
  if (error instanceof CliError) return error;
  if (error instanceof ORPCError && error.defined) {
    const code: unknown = error.code;
    const data: unknown = error.data;
    if (typeof code === "string" && isCode(code))
      return new CliError(code, error.message, { data });
  }
  const lost = lostServerError(error);
  if (lost) return lost;
  return new CliError(
    "ERROR",
    error instanceof Error ? error.message : String(error),
  );
}

/** The JSON object for a failure. */
export function errorJson(error: CliError): {
  ok: false;
  error: { code: Code; message: string; data?: unknown; hint?: string };
} {
  return {
    ok: false,
    error: {
      code: error.code,
      message: error.message,
      ...(error.data === undefined ? {} : { data: error.data }),
      ...(error.hint === undefined ? {} : { hint: error.hint }),
    },
  };
}

export const print = (value: unknown) =>
  process.stdout.write(`${JSON.stringify(value)}\n`);
