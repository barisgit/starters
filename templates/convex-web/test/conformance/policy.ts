import data from "./policy.json";
import type { BoundaryPolicy } from "./scan";

/**
 * The workspace dependency graph, kept in policy.json so a flag layer that
 * adds a workspace extends it with a policy.merge.json. Apps never import
 * each other; packages never import apps; domain and ui import no other
 * workspace; other workspaces reach the backend only through its generated
 * Convex API. A new workspace adds its entry there.
 */
export const policy: BoundaryPolicy = data;
