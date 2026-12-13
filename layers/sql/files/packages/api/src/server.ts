// The server's composition root: reads the environment once, opens the
// database and builds Better Auth, the logger and the oRPC handler. The web
// app's server routes and its server-side oRPC client go through `api()`.

import { createDatabase } from "@__PROJECT__/db";
import { createAuth, createAuthHandler } from "./auth";
import { apiEnv } from "./env";
import { createApiClient, createRpcHandler } from "./handlers";
import { consoleLogger } from "./log";
import type { ApiServices } from "./router";

function createApi() {
  const env = apiEnv();
  const database = createDatabase(env.DATABASE_URL);
  const log = consoleLogger(env.LOG_LEVEL);
  const auth = createAuth({
    database: database.auth,
    baseURL: env.SITE_URL,
    secret: env.BETTER_AUTH_SECRET,
    log,
  });
  const services: ApiServices = { auth, items: database.items, log };
  return {
    /** Better Auth's endpoints, mounted at /api/auth. */
    handleAuth: createAuthHandler(auth, log),
    /** The oRPC endpoint, mounted at the contract's `rpcPath`. */
    handleRpc: createRpcHandler(services),
    /** Who `headers` belong to, for the server render; null when signed out. */
    viewer: async (headers: Headers) => {
      const session = await auth.api.getSession({ headers });
      return session === null ? null : { email: session.user.email };
    },
    /** The API called in-process, for the server render. */
    client: (headers: () => Headers) => createApiClient(services, headers),
  };
}

let instance: ReturnType<typeof createApi> | undefined;

/** The server's one API instance, built on first use. */
export function api(): ReturnType<typeof createApi> {
  instance ??= createApi();
  return instance;
}
