// The page's oRPC client and React Query setup, and the notification text for
// a failed call.
import { createORPCClient, ORPCError } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { ContractRouterClient } from "@orpc/contract";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import {
  CONTRACT_HEADER,
  CONTRACT_VERSION,
  type Contract,
  type ErrorCode,
} from "@__PROJECT__/contract";
import { QueryClient } from "@tanstack/react-query";

/** The page's client to its own server at `origin`. */
export function createApi(origin: string) {
  const client: ContractRouterClient<Contract> = createORPCClient(
    new RPCLink({
      url: `${origin}/rpc`,
      headers: { [CONTRACT_HEADER]: String(CONTRACT_VERSION) },
    }),
  );
  return {
    client,
    orpc: createTanstackQueryUtils(client),
    queryClient: new QueryClient({
      defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
    }),
  };
}
export type Api = ReturnType<typeof createApi>;

const errorTitles: Record<ErrorCode, string> = {
  SERVER_OUTDATED: "Page and server differ; reload the page",
  NO_DEVICE: "Device not attached",
  BUSY: "Device busy",
};

const isErrorCode = (code: unknown): code is ErrorCode =>
  typeof code === "string" && Object.hasOwn(errorTitles, code);

/** Whether the server refused the call for speaking another contract version. */
export const isOutdated = (error: unknown) =>
  error instanceof ORPCError && error.defined && error.code === "SERVER_OUTDATED";

/** Title and message for a notification; contract refusals get their own title. */
export function errorText(error: unknown): { title: string; message: string } {
  if (error instanceof ORPCError) {
    const title =
      error.defined && isErrorCode(error.code)
        ? errorTitles[error.code]
        : `Error ${error.code}`;
    return { title, message: error.message };
  }
  if (error instanceof Error)
    return { title: "Request failed", message: error.message };
  return { title: "Request failed", message: String(error) };
}
