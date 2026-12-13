import { convexClient } from "@convex-dev/better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

// Talks to /api/auth on this origin, which forwards to Convex.
export const authClient = createAuthClient({
  plugins: [convexClient()],
});

/**
 * Ends the session, then loads the sign-in page in full so the server render
 * sees it gone. False when the session could not be ended.
 */
export async function signOut(): Promise<boolean> {
  try {
    const { error } = await authClient.signOut();
    if (error !== null) return false;
  } catch {
    return false;
  }
  window.location.assign("/sign-in");
  return true;
}
