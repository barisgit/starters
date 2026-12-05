// The contract's generic base, independent of what the server does: the
// contract version and its header, the errors every procedure can raise
// (`baseErrors`), the version guard the server runs before every call, and
// `procedure`, the builder each domain procedure starts from. contract.ts adds
// the domain's procedures on top, each with its own errors. Schemas and pure
// functions only, so any client can import it.

import { oc } from "@orpc/contract";
import { z } from "zod";

/**
 * Bump on every breaking change to the contract, base or domain: a removed or
 * renamed procedure or field, a narrowed input, a new required input. Clients
 * send it in CONTRACT_HEADER and the server refuses another version with
 * SERVER_OUTDATED, so a client never talks to a server started from other
 * code. Additive optional fields do not bump it.
 */
export const CONTRACT_VERSION = 1;
export const CONTRACT_HEADER = "x-__PROJECT__-contract";

/** The errors every procedure can raise, beside its own. */
export const baseErrors = {
  /** The client speaks another contract version (see CONTRACT_VERSION). */
  SERVER_OUTDATED: {
    status: 426,
    /** `client`: the version the client sent, null when it sent none. */
    data: z.object({
      server: z.number().int(),
      client: z.number().int().nullable(),
    }),
  },
} as const;
export type BaseErrorCode = keyof typeof baseErrors;

/** Every domain procedure starts here, so it carries `baseErrors`. */
export const procedure = oc.errors(baseErrors);

/**
 * The version guard: null when `sent` (the CONTRACT_HEADER value, null when
 * absent) is this CONTRACT_VERSION, else the SERVER_OUTDATED refusal.
 */
export function contractMismatch(sent: string | null): {
  message: string;
  data: z.infer<typeof baseErrors.SERVER_OUTDATED.data>;
} | null {
  const client = sent === null ? null : Number(sent);
  if (client === CONTRACT_VERSION) return null;
  return {
    message: `the server speaks contract v${CONTRACT_VERSION}, the client v${client ?? "(none)"}; stop the server and start it from the client's code`,
    data: {
      server: CONTRACT_VERSION,
      client: Number.isInteger(client) ? client : null,
    },
  };
}
