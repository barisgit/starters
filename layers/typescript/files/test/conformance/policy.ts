// The allowed imports between workspaces, read by scan.ts.
import data from "./policy.json";
import type { BoundaryPolicy } from "./scan";

/**
 * The workspace dependency graph, kept in policy.json so a layer that adds a
 * workspace extends it with a policy.merge.json. Apps never import each
 * other and packages never import apps. A new workspace adds its entry there.
 */
export const policy: BoundaryPolicy = data;
