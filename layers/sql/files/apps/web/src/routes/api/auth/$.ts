import { api } from "@__PROJECT__/api/server";
import { createFileRoute } from "@tanstack/react-router";

// Better Auth's endpoints, served from this origin so the session cookie is
// first-party.
export const Route = createFileRoute("/api/auth/$")({
  server: {
    handlers: {
      GET: ({ request }) => api().handleAuth(request),
      POST: ({ request }) => api().handleAuth(request),
    },
  },
});
