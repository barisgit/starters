// The oRPC client, typed by the contract. During the server render it calls
// the API in-process with the request's cookies; in the browser it posts to
// /api/rpc on this origin. `orpc` builds TanStack Query options from it.

import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { SimpleCsrfProtectionLinkPlugin } from "@orpc/client/plugins";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import { api } from "@__PROJECT__/api/server";
import { type Contract, rpcPath } from "@__PROJECT__/contract";
import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";

type Client = ContractRouterClient<Contract>;

const createClient = createIsomorphicFn()
  .server((): Client => api().client(getRequestHeaders))
  .client(
    (): Client =>
      createORPCClient(
        new RPCLink({
          url: `${window.location.origin}${rpcPath}`,
          // The header the server requires of every call (handlers.ts).
          plugins: [new SimpleCsrfProtectionLinkPlugin()],
        }),
      ),
  );

export const client: Client = createClient();

export const orpc = createTanstackQueryUtils(client);
