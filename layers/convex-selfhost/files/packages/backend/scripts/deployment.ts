// How `bun run setup` finds this checkout's deployment: the self-hosted
// backend `bun run selfhost:up` names in .env.local as CONVEX_SELF_HOSTED_URL,
// or else the Convex CLI's local one (CONVEX_DEPLOYMENT). This file replaces
// the convex layer's, which knows only the latter.

/** Reads a value from packages/backend/.env.local. */
type EnvLocal = (name: string) => Promise<string | undefined>;

async function selfHosted(env: EnvLocal): Promise<boolean> {
  return (await env("CONVEX_SELF_HOSTED_URL")) !== undefined;
}

/** Whether .env.local names a deployment. */
export async function deploymentConfigured(env: EnvLocal): Promise<boolean> {
  return (
    (await selfHosted(env)) || (await env("CONVEX_DEPLOYMENT")) !== undefined
  );
}

/**
 * Whether a running `bun run dev` pushes the functions itself. A
 * self-hosted backend always answers and takes a push at any time; the
 * CLI's local deployment answers only while `convex dev` holds it.
 */
export async function pushedByDev(env: EnvLocal): Promise<boolean> {
  const url = await env("CONVEX_URL");
  if (url === undefined || (await selfHosted(env))) return false;
  return fetch(`${url}/version`, { signal: AbortSignal.timeout(2000) })
    .then((response) => response.ok)
    .catch(() => false);
}
