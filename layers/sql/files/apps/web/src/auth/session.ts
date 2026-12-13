// Who is signed in, read from the session cookie on the server: the root
// route asks once per navigation and puts the answer in the router context.

import { api } from "@__PROJECT__/api/server";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";

/** Who is signed in, for display: the shell shows their email when known. */
export type Viewer = { readonly email: string | null };

/** The signed-in viewer, or null when the request has no session. */
export const getViewer = createServerFn({ method: "GET" }).handler(
  (): Promise<Viewer | null> => api().viewer(getRequestHeaders()),
);
