// Generated from crates/service/openapi.json by `bun run generate`; do not edit.

export interface paths {
  "/api/items": {
    /** List items, optionally by status, with counts over all items */
    get: operations["listItems"];
    /** Add an open item */
    post: operations["addItem"];
  };
  "/api/items/{id}/status": {
    /** Set an item's status; `changed` is false when it already had it */
    put: operations["setItemStatus"];
  };
  "/api/items/{id}": {
    /** Remove an item; its id is not used again */
    delete: operations["removeItem"];
  };
}

export interface components {
  schemas: {
    /** Every error response. */
    ApiError: {
      code: components["schemas"]["ErrorCode"];
      /** For people; branch on `code`. */
      message: string;
    };
    ErrorCode: "INVALID" | "NOT_FOUND" | "METHOD_NOT_ALLOWED" | "FORBIDDEN_HOST" | "INTERNAL";
    /** A titled thing to do. */
    Item: {
      /** Unique, and never reused after a removal. */
      id: number;
      status: components["schemas"]["Status"];
      title: string;
    };
    /** The items asked for, and counts over all items. */
    ItemList: {
      items: components["schemas"]["Item"][];
      summary: components["schemas"]["Summary"];
    };
    ItemPath: {
      id: number;
    };
    ListQuery: {
      /** Only items with this status. */
      status?: components["schemas"]["Status"] | null;
    };
    NewItem: {
      /** Trimmed, then 1 to 120 characters with no control characters. */
      title: string;
    };
    /** Whether an item still needs doing. Mirrors `app_core::Status`. */
    Status: "open" | "done";
    StatusChanged: {
      /** False when the item already had the status. */
      changed: boolean;
      item: components["schemas"]["Item"];
    };
    StatusUpdate: {
      status: components["schemas"]["Status"];
    };
    /** How many items are in each status. */
    Summary: {
      done: number;
      open: number;
    };
  };
}

export interface operations {
  listItems: {
    parameters: {
      query?: {
        /** Only items with this status. */
        status?: components["schemas"]["Status"];
      };
    };
    responses: {
      /** The items asked for, and counts over all items. */
      200: {
        content: {
          "application/json": components["schemas"]["ItemList"];
        };
      };
      /** INVALID: a value the API refuses */
      422: {
        content: {
          "application/json": components["schemas"]["ApiError"];
        };
      };
      /** INTERNAL: the server failed; its log has the cause */
      500: {
        content: {
          "application/json": components["schemas"]["ApiError"];
        };
      };
    };
  };
  addItem: {
    parameters: {};
    requestBody: {
      content: {
        "application/json": components["schemas"]["NewItem"];
      };
    };
    responses: {
      /** A titled thing to do. */
      201: {
        content: {
          "application/json": components["schemas"]["Item"];
        };
      };
      /** INVALID: a value the API refuses */
      422: {
        content: {
          "application/json": components["schemas"]["ApiError"];
        };
      };
      /** INTERNAL: the server failed; its log has the cause */
      500: {
        content: {
          "application/json": components["schemas"]["ApiError"];
        };
      };
    };
  };
  setItemStatus: {
    parameters: {
      path: {
        id: number;
      };
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["StatusUpdate"];
      };
    };
    responses: {
      200: {
        content: {
          "application/json": components["schemas"]["StatusChanged"];
        };
      };
      /** NOT_FOUND: no item has the id */
      404: {
        content: {
          "application/json": components["schemas"]["ApiError"];
        };
      };
      /** INVALID: a value the API refuses */
      422: {
        content: {
          "application/json": components["schemas"]["ApiError"];
        };
      };
      /** INTERNAL: the server failed; its log has the cause */
      500: {
        content: {
          "application/json": components["schemas"]["ApiError"];
        };
      };
    };
  };
  removeItem: {
    parameters: {
      path: {
        id: number;
      };
    };
    responses: {
      /** A titled thing to do. */
      200: {
        content: {
          "application/json": components["schemas"]["Item"];
        };
      };
      /** NOT_FOUND: no item has the id */
      404: {
        content: {
          "application/json": components["schemas"]["ApiError"];
        };
      };
      /** INVALID: a value the API refuses */
      422: {
        content: {
          "application/json": components["schemas"]["ApiError"];
        };
      };
      /** INTERNAL: the server failed; its log has the cause */
      500: {
        content: {
          "application/json": components["schemas"]["ApiError"];
        };
      };
    };
  };
}
