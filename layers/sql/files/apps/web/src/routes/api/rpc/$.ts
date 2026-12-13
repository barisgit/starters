import { api } from "@__PROJECT__/api/server";
import { createFileRoute } from "@tanstack/react-router";

// The oRPC API (packages/api), served from this origin with the session
// cookie. The browser's client (src/orpc.ts) posts here.
export const Route = createFileRoute("/api/rpc/$")({
  server: {
    handlers: {
      ANY: ({ request }) => api().handleRpc(request),
    },
  },
});
