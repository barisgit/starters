import { itemStatusIds } from "@__PROJECT__/domain";
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { literals } from "convex-helpers/validators";

export default defineSchema({
  items: defineTable({
    /** The Better Auth user id (the token's subject) of the owner. */
    ownerId: v.string(),
    title: v.string(),
    status: literals(...itemStatusIds),
  }).index("by_owner", ["ownerId"]),
});
