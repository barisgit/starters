// The API: the contract implemented over the item store. Every procedure
// runs for a signed-in user, whom the first middleware resolves from the
// request's session cookie; handlers get the user id and a logger through
// the context and read no environment.

import { implement } from "@orpc/server";
import { contract, Item } from "@__PROJECT__/contract";
import type { ItemStore } from "@__PROJECT__/db";
import { parseItemTitle } from "@__PROJECT__/domain";
import type { Auth } from "./auth";
import type { Logger } from "./log";

/** What the server passes every call. */
export type ApiContext = {
  /** The request's headers: the session cookie. */
  readonly headers: Headers;
  readonly auth: Auth;
  readonly items: ItemStore;
  readonly log: Logger;
};

const os = implement(contract)
  .$context<ApiContext>()
  .use(async ({ context, next, errors }) => {
    const session = await context.auth.api.getSession({
      headers: context.headers,
    });
    if (session === null) throw errors.UNAUTHORIZED();
    const userId = session.user.id;
    return next({ context: { userId, log: context.log.child({ userId }) } });
  });

/** The store keeps status as text; parsing makes it the contract's Item. */
const asItem = (item: unknown) => Item.parse(item);

export const router = os.router({
  items: {
    list: os.items.list.handler(async ({ context }) =>
      (await context.items.list(context.userId)).map(asItem),
    ),
    create: os.items.create.handler(async ({ input, context, errors }) => {
      const parsed = parseItemTitle(input.title);
      if (!parsed.ok) throw errors.INVALID_TITLE({ message: parsed.reason });
      const item = await context.items.create(context.userId, {
        title: parsed.title,
        status: "open",
      });
      context.log.info("Item created", { itemId: item.id });
      return asItem(item);
    }),
    setStatus: os.items.setStatus.handler(
      async ({ input, context, errors }) => {
        const item = await context.items.setStatus(
          context.userId,
          input.id,
          input.status,
        );
        if (item === null) throw errors.NOT_FOUND();
        return asItem(item);
      },
    ),
  },
});

/** The services every call shares: the context without the request. */
export type ApiServices = Omit<ApiContext, "headers">;
