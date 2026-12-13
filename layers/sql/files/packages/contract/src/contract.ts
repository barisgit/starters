// The API between the web app and its server: every procedure's input,
// output and errors. The server implements it (packages/api) and the web app
// calls it through the oRPC client, so a change here is a compile error on
// whichever side is stale. Schemas only, so the browser can load it.
//
// Errors declared here carry a message written for users; the web app shows
// those and nothing else (apps/web/src/shell/errors.ts).

import { oc } from "@orpc/contract";
import { itemStatusIds } from "@__PROJECT__/domain";
import { z } from "zod";

/** Where the web app serves the API: the server mounts it, the browser posts to it. */
export const rpcPath = "/api/rpc";

/** The errors every procedure can raise, beside its own. */
export const baseErrors = {
  UNAUTHORIZED: { status: 401, message: "Sign in to continue." },
} as const;

/** Every procedure starts here, so it carries `baseErrors`. */
const procedure = oc.errors(baseErrors);

export const ItemStatus = z.enum(itemStatusIds);

export const Item = z.object({
  id: z.uuid(),
  title: z.string(),
  status: ItemStatus,
  createdAt: z.date(),
});
export type Item = z.infer<typeof Item>;

export const contract = {
  items: {
    /** The signed-in user's Items, newest first. */
    list: procedure.output(z.array(Item)),
    /** Creates an open Item; INVALID_TITLE says what is wrong with the title. */
    create: procedure
      .errors({ INVALID_TITLE: { status: 400 } })
      .input(z.object({ title: z.string() }))
      .output(Item),
    /**
     * Sets an owned Item to `status`, so a retry is harmless. Another user's
     * Item is NOT_FOUND, like a missing one, so ids reveal nothing.
     */
    setStatus: procedure
      .errors({ NOT_FOUND: { status: 404, message: "Item not found." } })
      .input(z.object({ id: z.uuid(), status: ItemStatus }))
      .output(Item),
  },
};
export type Contract = typeof contract;
