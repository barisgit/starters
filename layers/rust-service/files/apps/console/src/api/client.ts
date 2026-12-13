// The service's API for the page: openapi-fetch typed by the paths generated
// from crates/service/openapi.json, on the page's own origin. A changed
// route or shape is a type error here and in the screens.

import type { components, paths } from "@__PROJECT__/openapi";
import createClient from "openapi-fetch";

export type Item = components["schemas"]["Item"];
export type Status = Item["status"];

export const api = createClient<paths>();

function messageOf(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("message" in error))
    return undefined;
  return typeof error.message === "string" ? error.message : undefined;
}

/**
 * The data of a call, or an Error with the API's message: the service
 * answers every failure with `{code, message}`, written for people.
 */
export async function unwrap<T>(
  call: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  const { data, error, response } = await call.catch(() => {
    throw new Error("The service is not reachable. Is it running?");
  });
  if (data !== undefined) return data;
  throw new Error(
    messageOf(error) ?? `The service answered ${response.status}.`,
  );
}
