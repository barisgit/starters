// The server's only environment reader. Locally `bun run setup` writes the
// values to .env.local at the repository root; deployed, the host sets them.

import { z } from "zod";
import { logLevels } from "./log";

const schema = z.object({
  /** The Postgres database, migrated by `bun run --cwd packages/db migrate`. */
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  /** The web app's origin: Better Auth's base URL and trusted origin. */
  SITE_URL: z.url(),
  /** Signs and encrypts Better Auth's sessions and tokens. */
  BETTER_AUTH_SECRET: z.string().min(32),
  /** The least severe level the server logs. */
  LOG_LEVEL: z.enum(logLevels).default("info"),
});

export type ApiEnv = z.infer<typeof schema>;

/**
 * Parsed on first use rather than at import, so building the web app needs
 * no environment. A missing or invalid value fails with the variable's name
 * and never its value.
 */
export function apiEnv(): ApiEnv {
  // biome-ignore lint/style/noProcessEnv: this module is the one place that reads it
  const parsed = schema.safeParse(process.env);
  if (parsed.success) return parsed.data;
  const names = [...new Set(parsed.error.issues.map((issue) => issue.path[0]))];
  throw new Error(
    `Invalid server environment: ${names.join(", ")}. Locally, run \`bun run setup\`, which writes them to .env.local.`,
  );
}
