// The backend's only environment reader. Values are set on the deployment
// with `convex env set`; `bun run setup` sets them for local development.

import { z } from "zod";
import { logLevels } from "./lib/log";

const schema = z.object({
  /** The web app's origin: Better Auth's base URL and trusted origin. */
  SITE_URL: z.url(),
  /** Signs and encrypts Better Auth's sessions and tokens. */
  BETTER_AUTH_SECRET: z.string().min(32),
  /** The least severe level the functions log. */
  LOG_LEVEL: z.enum(logLevels).default("info"),
});

export type BackendEnv = z.infer<typeof schema>;

/**
 * Parsed on use rather than at import, because Convex also loads modules to
 * analyse them. A missing or invalid value fails with the variable's name and
 * never its value.
 */
export function backendEnv(): BackendEnv {
  // Read by name: Convex's process.env does not behave as a plain object
  // when handed to Zod whole.
  // biome-ignore lint/style/noProcessEnv: this module is the one place that reads it
  const { SITE_URL, BETTER_AUTH_SECRET, LOG_LEVEL } = process.env;
  const parsed = schema.safeParse({ SITE_URL, BETTER_AUTH_SECRET, LOG_LEVEL });
  if (parsed.success) return parsed.data;
  const names = [...new Set(parsed.error.issues.map((issue) => issue.path[0]))];
  throw new Error(
    `Invalid backend environment: ${names.join(", ")}. Set them with \`bunx convex env set\` (local: \`bun run setup\`).`,
  );
}
