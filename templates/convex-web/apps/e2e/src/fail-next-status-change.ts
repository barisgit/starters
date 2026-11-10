import type { Page } from "@playwright/test";

/** Holds one row mutation pending, then returns a user-facing backend error. */
export async function failNextStatusChange(page: Page) {
  let reject: () => void = () => {
    throw new Error("No status change is pending.");
  };
  let intercepted = false;
  await page.routeWebSocket(/\/api\/.*sync/, (socket) => {
    const server = socket.connectToServer();
    socket.onMessage((message) => {
      const request: unknown = JSON.parse(String(message));
      if (
        !intercepted &&
        typeof request === "object" &&
        request !== null &&
        "type" in request &&
        request.type === "Mutation" &&
        "udfPath" in request &&
        request.udfPath === "items:setStatus" &&
        "requestId" in request
      ) {
        intercepted = true;
        reject = () =>
          socket.send(
            JSON.stringify({
              type: "MutationResponse",
              requestId: request.requestId,
              success: false,
              result: "Rejected for this test",
              logLines: [],
              errorData: "Try marking this item again.",
            }),
          );
      } else server.send(message);
    });
  });
  return { reject: () => reject() };
}
