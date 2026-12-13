import { ConvexError } from "convex/values";

/**
 * The message to show for a failed call: the text a function threw as a
 * ConvexError, which is written for users, else `fallback`. Other errors can
 * hold internals and are not shown.
 */
export function errorMessage(
  error: unknown,
  fallback = "Something went wrong. Try again.",
): string {
  if (error instanceof ConvexError && typeof error.data === "string")
    return error.data;
  return fallback;
}
