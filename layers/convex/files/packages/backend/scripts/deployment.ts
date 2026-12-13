// How `bun run setup` finds this checkout's deployment: the Convex CLI's
// local one, which `convex dev` names in .env.local as CONVEX_DEPLOYMENT.
// Another kind of deployment replaces this file.

/** Reads a value from packages/backend/.env.local. */
type EnvLocal = (name: string) => Promise<string | undefined>;

/** Whether .env.local names a deployment. */
export async function deploymentConfigured(env: EnvLocal): Promise<boolean> {
  return (await env("CONVEX_DEPLOYMENT")) !== undefined;
}

/**
 * Whether a running `bun run dev` pushes the functions itself. The CLI's
 * local deployment answers only while `convex dev` holds it.
 */
export async function pushedByDev(env: EnvLocal): Promise<boolean> {
  const url = await env("CONVEX_URL");
  if (url === undefined) return false;
  return fetch(`${url}/version`, { signal: AbortSignal.timeout(2000) })
    .then((response) => response.ok)
    .catch(() => false);
}
