import { itemStatuses, parseItemTitle } from "@__PROJECT__/domain";
import { ConvexError, v } from "convex/values";
import { userMutation, userQuery } from "./lib/functions";

/** The signed-in user's Items, newest first. */
export const list = userQuery({
  args: {},
  handler: async (ctx) =>
    await ctx.db
      .query("items")
      .withIndex("by_owner", (q) => q.eq("ownerId", ctx.userId))
      .order("desc")
      .collect(),
});

/** Creates an open Item owned by the signed-in user. */
export const create = userMutation({
  args: { title: v.string() },
  handler: async (ctx, args) => {
    const parsed = parseItemTitle(args.title);
    if (!parsed.ok) throw new ConvexError(parsed.reason);
    const id = await ctx.db.insert("items", {
      ownerId: ctx.userId,
      title: parsed.title,
      status: "open",
    });
    ctx.log.info("Item created", { itemId: id });
    return id;
  },
});

/** Moves one of the signed-in user's Items to its next status. */
export const advance = userMutation({
  args: { id: v.id("items") },
  handler: async (ctx, args) => {
    const item = await ctx.db.get("items", args.id);
    // Someone else's Item is reported as missing, so ids reveal nothing.
    if (item === null || item.ownerId !== ctx.userId)
      throw new ConvexError("Item not found.");
    await ctx.db.patch("items", item._id, {
      status: itemStatuses[item.status].next,
    });
  },
});
