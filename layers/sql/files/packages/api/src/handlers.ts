// The API's two ways in, with the same fault logging: over HTTP for the
// browser (createRpcHandler) and in-process for the server render
// (createApiClient).

import { createRouterClient, ORPCError, onError } from "@orpc/server";
import { RPCHandler } from "@orpc/server/fetch";
import { SimpleCsrfProtectionHandlerPlugin } from "@orpc/server/plugins";
import { rpcPath } from "@__PROJECT__/contract";
import { type Logger, safeCause } from "./log";
import { type ApiServices, router } from "./router";

/**
 * Logs a fault: errors that are not an answer to the caller. Declared and
 * client errors (signed out, invalid input, not found) are the caller's to
 * handle; anything else, or a status of 500 and up, is the server's.
 */
function logFault(log: Logger) {
  return (error: unknown) => {
    if (error instanceof ORPCError && error.status < 500) return;
    log.error("Call failed", { cause: safeCause(error) });
  };
}

/**
 * The API over HTTP at the contract's `rpcPath`. Calls must carry the header
 * the browser's link adds (SimpleCsrfProtectionLinkPlugin): another site can
 * send the session cookie with a form post, but not a custom header.
 */
export function createRpcHandler(services: ApiServices) {
  const rpc = new RPCHandler(router, {
    plugins: [new SimpleCsrfProtectionHandlerPlugin()],
    interceptors: [onError(logFault(services.log))],
  });
  return async (request: Request): Promise<Response> => {
    const { response } = await rpc.handle(request, {
      prefix: rpcPath,
      context: { ...services, headers: request.headers },
    });
    return response ?? new Response("Not found", { status: 404 });
  };
}

/**
 * The API called in-process, for the server render. `headers` is read on
 * every call, so one client serves each request as that request's user.
 */
export function createApiClient(services: ApiServices, headers: () => Headers) {
  return createRouterClient(router, {
    context: () => ({ ...services, headers: headers() }),
    interceptors: [onError(logFault(services.log))],
  });
}
