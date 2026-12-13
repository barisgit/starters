// The web app's composition root: it builds the Convex and query clients
// once per router and hands them to every route through the router context.

import { ConvexQueryClient } from "@convex-dev/react-query";
import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";
import { env } from "./env";
import { routeTree } from "./routeTree.gen";
import { ErrorPage } from "./shell/ErrorPage";
import { NotFoundPage } from "./shell/NotFoundPage";

export function getRouter() {
  // expectAuth: queries wait until auth is settled, so a signed-in page never
  // briefly runs its queries as signed out. __root.tsx settles a signed-out
  // visitor as anonymous.
  const convexQueryClient = new ConvexQueryClient(env.CONVEX_URL, {
    expectAuth: true,
  });
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        queryKeyHashFn: convexQueryClient.hashFn(),
        queryFn: convexQueryClient.queryFn(),
      },
    },
  });
  convexQueryClient.connect(queryClient);

  const router = createRouter({
    routeTree,
    defaultPreload: "intent",
    context: { queryClient, convexQueryClient },
    scrollRestoration: true,
    defaultErrorComponent: ErrorPage,
    defaultNotFoundComponent: NotFoundPage,
  });
  setupRouterSsrQueryIntegration({ router, queryClient });
  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
  interface StaticDataRouteOption {
    /** The shell's column, header included: narrow for a lone form such as sign-in. */
    column?: "narrow";
  }
}
