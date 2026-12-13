import type { Page } from "@playwright/test";

// The fields of the Convex sync protocol's messages read here.
type ClientMessage = {
  type: string;
  udfPath?: string;
  modifications?: { type: string; queryId: number; udfPath?: string }[];
};
type QueryChange = { type: string; queryId: number; journal?: unknown };
type ServerMessage = { type: string; modifications?: QueryChange[] };

/** Fails the changes to the list's queries in a pushed transition. */
function failed(update: ServerMessage, listQueries: Set<number>): string {
  const modifications = update.modifications?.map((change) =>
    change.type === "QueryUpdated" && listQueries.has(change.queryId)
      ? {
          type: "QueryFailed",
          queryId: change.queryId,
          errorMessage: "Rejected for this test",
          logLines: [],
          journal: change.journal,
        }
      : change,
  );
  return JSON.stringify({ ...update, modifications });
}

/**
 * Once an item is added, turns every update of the Items list the backend
 * pushes into a query failure until `repair()`.
 */
export async function failListRefreshes(page: Page) {
  let added = false;
  let repaired = false;
  await page.routeWebSocket(/\/api\/.*sync/, (socket) => {
    const server = socket.connectToServer();
    // The ids this connection subscribed the list under.
    const listQueries = new Set<number>();
    socket.onMessage((message) => {
      const request: ClientMessage = JSON.parse(String(message));
      for (const change of request.modifications ?? [])
        if (change.type === "Add" && change.udfPath === "items:list")
          listQueries.add(change.queryId);
      if (request.type === "Mutation" && request.udfPath === "items:create")
        added = true;
      server.send(message);
    });
    server.onMessage((message) => {
      const update: ServerMessage = JSON.parse(String(message));
      socket.send(
        added && !repaired && update.type === "Transition"
          ? failed(update, listQueries)
          : message,
      );
    });
  });
  return {
    repair() {
      repaired = true;
    },
  };
}
