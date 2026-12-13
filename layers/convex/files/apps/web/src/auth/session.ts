// Connects the Convex client's auth to the Better Auth session, in place of
// ConvexBetterAuthProvider from @convex-dev/better-auth.
//
// ConvexProviderWithAuth (convex/react) re-authenticates whenever
// `fetchAccessToken` changes, and does so by clearing auth first, so live
// queries briefly run signed out. The library's provider builds a new
// `fetchAccessToken` when the session id goes from unknown to known on every
// full page load, while the token from the server render is already in use.
// Here the session id is read from that token's own `sessionId` claim, so the
// key only changes when the session really does (sign-in, sign-out).

import { useCallback, useMemo } from "react";
import { z } from "zod";
import { authClient } from "./auth-client";

/** What ConvexProviderWithAuth asks of its `useAuth` hook. */
type ConvexAuth = {
  isLoading: boolean;
  isAuthenticated: boolean;
  fetchAccessToken: (args: {
    forceRefreshToken: boolean;
  }) => Promise<string | null>;
};

/**
 * The claims used from a token: the session the Better Auth Convex plugin
 * adds, and the user's email, which it copies from the user record.
 */
const tokenClaims = z.object({
  sessionId: z.string().min(1),
  email: z.string().optional(),
});

/** A Convex token's claims, or null if unreadable. Not a verification. */
function claimsOf(token: string | null): z.infer<typeof tokenClaims> | null {
  const payload = token?.split(".")[1];
  if (payload === undefined) return null;
  try {
    const json = atob(payload.replaceAll("-", "+").replaceAll("_", "/"));
    const claims = tokenClaims.safeParse(JSON.parse(json));
    return claims.success ? claims.data : null;
  } catch {
    return null;
  }
}

function sessionIdOf(token: string | null): string | null {
  return claimsOf(token)?.sessionId ?? null;
}

/** Who is signed in, for display: the shell shows their email when known. */
export type Viewer = { readonly email: string | null };

/** The viewer a token from the server render belongs to, or null. */
export function viewerOf(token: string | null): Viewer | null {
  const claims = claimsOf(token);
  return claims === null ? null : { email: claims.email ?? null };
}

/**
 * Builds the `useAuth` hook for ConvexProviderWithAuth. Call it once per
 * mounted provider with the token from the server render (null when signed
 * out); later tokens come from the session.
 */
export function sessionAuth(initialToken: string | null): () => ConvexAuth {
  const initialSessionId = sessionIdOf(initialToken);
  // The last token fetched, and the session it was fetched for.
  let cached =
    initialToken === null || initialSessionId === null
      ? null
      : { sessionId: initialSessionId, token: initialToken };

  return function useSessionAuth(): ConvexAuth {
    const { data, isPending } = authClient.useSession();
    // Until the session loads, the server render's token says who is signed in.
    const sessionId = isPending ? initialSessionId : (data?.session.id ?? null);

    const fetchAccessToken = useCallback(
      async ({ forceRefreshToken }: { forceRefreshToken: boolean }) => {
        if (sessionId === null) return null;
        if (!forceRefreshToken && cached?.sessionId === sessionId)
          return cached.token;
        const { data: fetched } = await authClient.convex.token({
          fetchOptions: { throw: false },
        });
        const token = fetched?.token ?? null;
        cached = token === null ? null : { sessionId, token };
        return token;
      },
      [sessionId],
    );

    return useMemo(
      () => ({
        isLoading: sessionId === null && isPending,
        isAuthenticated: sessionId !== null,
        fetchAccessToken,
      }),
      [sessionId, isPending, fetchAccessToken],
    );
  };
}
