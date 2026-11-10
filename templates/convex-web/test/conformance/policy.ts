import type { BoundaryPolicy } from "./scan";

/**
 * The workspace dependency graph. Apps never import each other; packages
 * never import apps; domain and ui import no other workspace; other
 * workspaces reach the backend only through its generated Convex API.
 * A new workspace adds its entry here.
 */
export const policy: BoundaryPolicy = {
  imports: {
    "apps/web": ["packages/backend", "packages/domain", "packages/ui"],
    "apps/e2e": [],
    "packages/backend": ["packages/domain"],
    "packages/domain": [],
    "packages/ui": [],
  },
  surfaces: {
    "packages/backend": ["convex/_generated/"],
  },
};
