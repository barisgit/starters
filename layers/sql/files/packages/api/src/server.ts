// The server's composition root: reads the environment once, opens the
// database and builds Better Auth, the logger and the oRPC handler. The web
// app's server routes and its server-side oRPC client go through `api()`.

import { ORPCError, onError } from "@orpc/server";
import { RPCHandler } from "@orpc/server/fetch";
import { rpcPath } from "@__PROJECT__/contract";
import { createDatabase } from "@__PROJECT__/db";
import { createAuth } from "./auth";
import { apiEnv } from "./env";
import { consoleLogger } from "./log";
import { type ApiServices, createApiClient, router } from "./router";

function createApi() {
  const env = apiEnv();
  const database = createDatabase(env.DATABASE_URL);
  const auth = createAuth({
    database: database.auth,
    baseURL: env.SITE_URL,
    secret: env.BETTER_AUTH_SECRET,
  });
  const log = consoleLogger(env.LOG_LEVEL);
  const services: ApiServices = { auth, items: database.items, log };
  const rpc = new RPCHandler(router, {
    interceptors: [
      // Declared errors are answers (signed out, not found); anything else
      // is a fault the user sees only as a generic message.
      onError((error) => {
        if (!(error instanceof ORPCError && error.defined))
          log.error("Call failed", { cause: error });
      }),
    ],
  });
  return {
    /** Better Auth's endpoints, mounted at /api/auth. */
    handleAuth: (request: Request) => auth.handler(request),
    /** The oRPC endpoint, mounted at the contract's `rpcPath`. */
    handleRpc: async (request: Request): Promise<Response> => {
      const { response } = await rpc.handle(request, {
        prefix: rpcPath,
        context: { ...services, headers: request.headers },
      });
      return response ?? new Response("Not found", { status: 404 });
    },
    /** Who `headers` belong to, for the server render; null when signed out. */
    viewer: async (headers: Headers) => {
      const session = await auth.api.getSession({ headers });
      return session === null ? null : { email: session.user.email };
    },
    /** The API called in-process; see createApiClient. */
    client: (headers: () => Headers) => createApiClient(services, headers),
  };
}

let instance: ReturnType<typeof createApi> | undefined;

/** The server's one API instance, built on first use. */
export function api(): ReturnType<typeof createApi> {
  instance ??= createApi();
  return instance;
}
