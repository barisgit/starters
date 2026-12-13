// The outcome table without a server: ERROR for anything unexpected, contract
// codes kept, a lost server's socket errors, and the numbers agents rely on.
// cli.test.ts covers every other code end to end.
import { expect, test } from "bun:test";
import { ORPCError } from "@orpc/client";
import { CliError, errorJson, exits, toCliError } from "./outcome";

test("an unexpected failure is ERROR, exit 1", () => {
  const failure = toCliError(new TypeError("boom"));
  expect(errorJson(failure)).toEqual({
    ok: false,
    error: { code: "ERROR", message: "boom" },
  });
  expect(exits[failure.code].exit).toBe(1);
  expect(toCliError("text").code).toBe("ERROR");
});

test("a declared contract error keeps its code and data; an undeclared one is ERROR", () => {
  const busy = new ORPCError("BUSY", {
    defined: true,
    message: "dev-1 is running probe for a",
    data: { device: "dev-1", heldBy: "a", action: "probe" },
  });
  expect(errorJson(toCliError(busy)).error).toMatchObject({
    code: "BUSY",
    data: { heldBy: "a" },
  });
  expect(toCliError(new ORPCError("BUSY", { defined: false })).code).toBe(
    "ERROR",
  );
});

test("a refused connection is SERVER_UNAVAILABLE; a CliError passes through", () => {
  const refused = Object.assign(new Error("connect"), { code: "ECONNREFUSED" });
  expect(toCliError(refused).code).toBe("SERVER_UNAVAILABLE");
  const usage = new CliError("USAGE", "no", { hint: "yes" });
  expect(toCliError(usage)).toBe(usage);
  expect(errorJson(usage).error).toEqual({
    code: "USAGE",
    message: "no",
    hint: "yes",
  });
});

test("a connection the server resets mid-call is SERVER_UNAVAILABLE; other coded errors stay ERROR", () => {
  // What Bun's fetch throws when the server stops or restarts during a call or a stream.
  const reset = Object.assign(
    new TypeError(
      "ECONNRESET: The socket connection was closed unexpectedly. For more information, pass `verbose: true` in the second argument to fetch()",
    ),
    {
      code: "ECONNRESET",
      path: "http://127.0.0.1:8089/rpc/devices/run",
      errno: 0,
    },
  );
  const lost = toCliError(reset);
  expect(errorJson(lost).error).toMatchObject({
    code: "SERVER_UNAVAILABLE",
    message: expect.stringContaining("ECONNRESET"),
    hint: expect.any(String),
  });
  expect(exits[lost.code].exit).toBe(4);
  for (const code of ["ERR_INVALID_ARG_TYPE", "toString", 104])
    expect(toCliError(Object.assign(new Error("x"), { code })).code).toBe(
      "ERROR",
    );
});

test("the exit codes are stable", () => {
  expect(
    Object.fromEntries(
      Object.entries(exits).map(([code, { exit }]) => [code, exit]),
    ),
  ).toEqual({
    OK: 0,
    ERROR: 1,
    USAGE: 2,
    ACTION_FAILED: 3,
    SERVER_UNAVAILABLE: 4,
    SERVER_OUTDATED: 5,
    SERVER_MODE: 6,
    NO_DEVICE: 10,
    BUSY: 11,
  });
});
