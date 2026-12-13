import { createFileRoute } from "@tanstack/react-router";
import { handler } from "../../../auth/auth-server";

// Better Auth's endpoints, served from this origin so the session cookie is
// first-party, and forwarded to the Convex deployment.
export const Route = createFileRoute("/api/auth/$")({
  server: {
    handlers: {
      GET: ({ request }) => handler(request),
      POST: ({ request }) => handler(request),
    },
  },
});
