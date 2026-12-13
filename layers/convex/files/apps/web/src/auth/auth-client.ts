import { convexClient } from "@convex-dev/better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

// Talks to /api/auth on this origin, which forwards to Convex.
export const authClient = createAuthClient({
  plugins: [convexClient()],
});

/** Ends the session; a full load lets the server render see it is gone. */
export async function signOut() {
  await authClient.signOut();
  window.location.assign("/sign-in");
}
