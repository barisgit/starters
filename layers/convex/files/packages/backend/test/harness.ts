// The Convex backend run in-process by convex-test.

import { join } from "node:path";
import { convexTest } from "convex-test";
import schema from "../convex/schema";

/** What import.meta.glob would give convex-test: a loader per module under root. */
function modulesUnder(root: string): Record<string, () => Promise<unknown>> {
  const paths = new Bun.Glob("**/*.{ts,js}").scanSync({ cwd: root });
  return Object.fromEntries(
    Array.from(paths)
      .filter((path) => !path.endsWith(".d.ts"))
      .map((path) => {
        const file = join(root, path);
        return [file, () => import(file)];
      }),
  );
}

const modules = modulesUnder(join(import.meta.dir, "../convex"));

/** An isolated in-memory backend. */
export function backend() {
  return convexTest(schema, modules);
}
