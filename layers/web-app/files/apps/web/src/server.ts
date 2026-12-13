// The server entry: TanStack Start's handler, with a client's disconnect
// marked as such. When the client goes away mid-request, Start stops by
// throwing the request signal's abort reason, and h3 logs every error that
// is not an HTTPError as an unhandled 500. Aborting with a 499 HTTPError
// (client closed request) keeps the cancellation and drops that log line;
// every other error still logs, including a server function's failed read
// of a body the client cut off. Upstream: TanStack/router#8521.
import handler, {
  createServerEntry,
} from "@tanstack/react-start/server-entry";
import { HTTPError } from "h3";

export default createServerEntry({
  fetch(request, options) {
    const client = request.signal;
    const controller = new AbortController();
    const abort = () =>
      controller.abort(
        new HTTPError({
          status: 499,
          statusText: "Client Closed Request",
          cause: client.reason,
        }),
      );
    if (client.aborted) abort();
    else client.addEventListener("abort", abort, { once: true });
    // Shadows the signal on this request object, so the host's additions to
    // it (client IP, waitUntil) and its body stay as they are.
    Object.defineProperty(request, "signal", { value: controller.signal });
    return handler.fetch(request, options);
  },
});
