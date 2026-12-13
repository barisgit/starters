// Better Auth on the project's database: email and password accounts with
// sessions in a first-party cookie. Add providers or plugins here; the web
// app's auth client mirrors client plugins, and a plugin's tables go in
// packages/db's schema.

import type { Database } from "@__PROJECT__/db";
import { betterAuth } from "better-auth/minimal";

export function createAuth(options: {
  readonly database: Database["auth"];
  readonly baseURL: string;
  readonly secret: string;
}) {
  return betterAuth({
    baseURL: options.baseURL,
    secret: options.secret,
    database: options.database,
    // No email delivery is configured, so addresses are not verified. Add a
    // mail sender and requireEmailVerification before real users sign up.
    emailAndPassword: { enabled: true, requireEmailVerification: false },
  });
}

export type Auth = ReturnType<typeof createAuth>;
