// Better Auth on the project's database: email and password accounts with
// sessions in a first-party cookie. Add providers or plugins here; the web
// app's auth client mirrors client plugins, and a plugin's tables go in
// packages/db's schema.

import type { Database } from "@__PROJECT__/db";
import { betterAuth } from "better-auth/minimal";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import type { Logger } from "./log";

export function createAuth(options: {
  readonly database: Database["auth"];
  readonly baseURL: string;
  readonly secret: string;
  readonly log: Logger;
}) {
  return betterAuth({
    baseURL: options.baseURL,
    secret: options.secret,
    database: options.database,
    // No email delivery is configured, so addresses are not verified. Add a
    // mail sender and requireEmailVerification before real users sign up.
    emailAndPassword: { enabled: true, requireEmailVerification: false },
    logger: { level: "debug", log: authLog(options.log) },
    // Faults leave the handler (createAuthHandler logs them) instead of
    // being printed with the failed query's parameters.
    onAPIError: { throw: true },
    // Last, so it sees every cookie: a session read inside a request (the
    // server render, /api/rpc) renews the session, and this plugin sends the
    // renewed cookie with the response; without it the cookie expires.
    plugins: [tanstackStartCookies()],
  });
}

export type Auth = ReturnType<typeof createAuth>;

/**
 * Better Auth's endpoints over HTTP. Refusals (wrong password, signed out)
 * are its own responses; a fault, such as the database being down, is
 * logged and answered with a bare 500.
 */
export function createAuthHandler(auth: Auth, log: Logger) {
  return async (request: Request): Promise<Response> => {
    try {
      return await auth.handler(request);
    } catch (error) {
      log.error("Auth request failed", { cause: safeCause(error) });
      return new Response(null, { status: 500 });
    }
  };
}

/** Better Auth's own lines through the project's logger. */
function authLog(log: Logger) {
  return (
    level: "debug" | "info" | "warn" | "error",
    message: string,
    ...args: unknown[]
  ) => {
    const error = args.find((arg) => arg instanceof Error);
    log[level](`Better Auth: ${message}`.trim(), {
      cause: error === undefined ? undefined : safeCause(error),
    });
  };
}

/**
 * The error to log for `error`. A failed query's error holds its SQL and
 * parameters (emails, session tokens), so only the bottom of the cause
 * chain is logged: the driver's error, which has neither.
 */
function safeCause(error: unknown): unknown {
  return error instanceof Error && error.cause instanceof Error
    ? safeCause(error.cause)
    : error;
}
