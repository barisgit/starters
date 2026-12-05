// The allowed imports between workspaces, read by scan.ts.
import type { BoundaryPolicy } from "./scan";

/**
 * The workspace dependency graph. Only the server reaches devices: it alone
 * imports core (the router and actions) and the native addon. The CLI
 * reaches the server over HTTP, so it imports the contract and runtime (env,
 * server file, server log, temp dirs) only. contract, runtime, native and ui
 * import no other workspace. A new workspace adds its entry here.
 */
export const policy: BoundaryPolicy = {
  imports: {
    "apps/cli": ["packages/contract", "packages/runtime"],
    "apps/server": [
      "packages/contract",
      "packages/core",
      "packages/native",
      "packages/runtime",
      "packages/ui",
    ],
    "packages/contract": [],
    "packages/core": [
      "packages/contract",
      "packages/native",
      "packages/runtime",
    ],
    "packages/native": [],
    "packages/runtime": [],
    "packages/ui": [],
  },
  surfaces: {
    "packages/core": ["clock", "devices", "fake-devices", "native", "router"],
    "packages/runtime": ["env", "server-file", "server-log", "temp-dirs"],
  },
};
