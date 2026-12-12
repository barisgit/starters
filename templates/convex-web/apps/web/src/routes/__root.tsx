import type { ConvexQueryClient } from "@convex-dev/react-query";
import type { QueryClient } from "@tanstack/react-query";
import {
  createRootRouteWithContext,
  HeadContent,
  Outlet,
  Scripts,
} from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { ConvexProviderWithAuth } from "convex/react";
import { type ReactNode, useEffect, useState } from "react";
import { getToken } from "../auth/auth-server";
import { sessionAuth, viewerOf } from "../auth/session";
import { AppShell } from "../shell/AppShell";
import { ErrorPage } from "../shell/ErrorPage";
import appCss from "../styles.css?url";

const getAuthToken = createServerFn({ method: "GET" }).handler(
  async () => (await getToken()) ?? null,
);

export const Route = createRootRouteWithContext<{
  queryClient: QueryClient;
  convexQueryClient: ConvexQueryClient;
}>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "__PROJECT__" },
    ],
    links: [{ rel: "stylesheet", href: appCss }],
  }),
  beforeLoad: async ({ context }) => {
    const token = await getAuthToken();
    // During SSR, Convex queries go over HTTP; give that client the session.
    // In the browser serverHttpClient is undefined and the provider below
    // handles auth.
    if (token !== null)
      context.convexQueryClient.serverHttpClient?.setAuth(token);
    return { isAuthenticated: token !== null, token, viewer: viewerOf(token) };
  },
  component: RootComponent,
  // When the root's own beforeLoad fails the root component does not render,
  // so the error page brings the document, with no viewer to show.
  errorComponent: ({ error }) => (
    <RootDocument>
      <AppShell viewer={null}>
        <ErrorPage error={error} />
      </AppShell>
    </RootDocument>
  ),
});

function RootComponent() {
  const { convexQueryClient, token, viewer } = Route.useRouteContext();
  // Built once: the hook must keep its identity, and only the first token,
  // from the server render, is needed (auth/session.ts).
  const [useAuth] = useState(() => sessionAuth(token));

  // expectAuth (router.tsx) pauses the Convex socket until auth is set, and
  // the provider sets it only for a signed-in visitor, so settle a signed-out
  // visitor as anonymous.
  useEffect(() => {
    if (token === null)
      convexQueryClient.convexClient.setAuth(() => Promise.resolve(null));
  }, [convexQueryClient, token]);

  return (
    <ConvexProviderWithAuth
      client={convexQueryClient.convexClient}
      useAuth={useAuth}
    >
      <RootDocument>
        <AppShell viewer={viewer}>
          <Outlet />
        </AppShell>
      </RootDocument>
    </ConvexProviderWithAuth>
  );
}

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}
