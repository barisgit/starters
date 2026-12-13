// The backend's composition root: every public function is built from these
// wrappers, which resolve the signed-in user and hand the function its
// collaborators (the user id and a logger) through ctx. Functions never read
// the environment or construct clients themselves.

import { ConvexError } from "convex/values";
import {
  customCtx,
  customMutation,
  customQuery,
} from "convex-helpers/server/customFunctions";
import { mutation, type QueryCtx, query } from "../_generated/server";
import { backendEnv } from "../env";
import { convexLogger, type Logger } from "./log";

/** Thrown to the client when a function needs a signed-in user. */
export const signInRequired = "Sign in to continue.";

/** The collaborators a user function receives. */
export type UserContext = { readonly userId: string; readonly log: Logger };

async function userContext(ctx: QueryCtx): Promise<UserContext> {
  const identity = await ctx.auth.getUserIdentity();
  if (identity === null) throw new ConvexError(signInRequired);
  const userId = identity.subject;
  return {
    userId,
    log: convexLogger(backendEnv().LOG_LEVEL).child({ userId }),
  };
}

/** A query that only a signed-in user may run. */
export const userQuery = customQuery(query, customCtx(userContext));

/** A mutation that only a signed-in user may run. */
export const userMutation = customMutation(mutation, customCtx(userContext));
