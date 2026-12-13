import { ORPCError } from "@orpc/client";

/**
 * The message to show for a failed call: the message of an error the
 * contract declares, which is written for users, else `fallback`. Other
 * errors can hold internals and are not shown.
 */
export function errorMessage(
  error: unknown,
  fallback = "Something went wrong. Try again.",
): string {
  if (error instanceof ORPCError && error.defined) return error.message;
  return fallback;
}
