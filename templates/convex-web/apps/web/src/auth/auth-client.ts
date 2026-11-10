import { convexClient } from "@convex-dev/better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

// Talks to /api/auth on this origin, which forwards to Convex.
export const authClient = createAuthClient({
  plugins: [convexClient()],
});
