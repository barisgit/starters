import type { QueryClient } from "@tanstack/react-query";
import {
  createRootRouteWithContext,
  HeadContent,
  Outlet,
  Scripts,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import { getViewer } from "../auth/session";
import { AppShell } from "../shell/AppShell";
import { ErrorPage } from "../shell/ErrorPage";
import appCss from "../styles.css?url";

export const Route = createRootRouteWithContext<{
  queryClient: QueryClient;
}>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "__PROJECT__" },
    ],
    links: [{ rel: "stylesheet", href: appCss }],
  }),
  beforeLoad: async () => {
    const viewer = await getViewer();
    return { isAuthenticated: viewer !== null, viewer };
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
  const { viewer } = Route.useRouteContext();
  return (
    <RootDocument>
      <AppShell viewer={viewer}>
        <Outlet />
      </AppShell>
    </RootDocument>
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
