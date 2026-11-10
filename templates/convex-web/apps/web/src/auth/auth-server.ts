// Server only: the /api/auth proxy and the session token used during SSR.
import { convexBetterAuthReactStart } from "@convex-dev/better-auth/react-start";
import { env } from "../env";

export const { handler, getToken } = convexBetterAuthReactStart({
  convexUrl: env.CONVEX_URL,
  convexSiteUrl: env.CONVEX_SITE_URL,
});
