import { z } from "zod";

// The web app's only environment reader. Everything else imports `env`.
const schema = z.object({
  /** Convex functions: queries, mutations and the client's websocket. */
  CONVEX_URL: z.url(),
  /** Convex HTTP actions: the auth routes the web app proxies to. */
  CONVEX_SITE_URL: z.url(),
});

function parseEnv(): z.infer<typeof schema> {
  const parsed = schema.safeParse({
    CONVEX_URL: import.meta.env.CONVEX_URL,
    // Self-hosted backends advertise their internal HTTP-actions origin to
    // the CLI, which rewrites CONVEX_SITE_URL. The browser needs the host port.
    CONVEX_SITE_URL:
      import.meta.env.CONVEX_SITE_URL_SELFHOST ??
      import.meta.env.CONVEX_SITE_URL,
  });
  if (parsed.success) return parsed.data;
  const names = [...new Set(parsed.error.issues.map((issue) => issue.path[0]))];
  throw new Error(
    `Invalid web environment: ${names.join(", ")}. Locally, run \`bun run setup\`, which writes them to packages/backend/.env.local.`,
  );
}

export const env = parseEnv();
