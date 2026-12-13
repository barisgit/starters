import { expect, test } from "bun:test";
import { join } from "node:path";
import { defaultLayersRoot } from "../src/commands";

// convex and sql are the same web app on two backends, so these files are
// copies; a change to one must reach the other. A file that has to differ
// leaves this list.
const shared = [
  "packages/domain/package.json",
  "packages/domain/tsconfig.json",
  "packages/domain/src/index.ts",
  "packages/domain/src/items.ts",
  "packages/domain/src/items.test.ts",
  "apps/e2e/package.json",
  "apps/e2e/tsconfig.json",
  "apps/e2e/journeys/errors.spec.ts",
  "apps/e2e/src/accessible.ts",
  "apps/e2e/src/hydrated.ts",
  "apps/e2e/src/playwright-config.test.ts",
  "apps/web/tsconfig.json",
  "apps/web/src/styles.css",
  "apps/web/src/routes/index.tsx",
  "apps/web/src/routes/sign-in.tsx",
  "apps/web/src/auth/SignInPage.tsx",
  "apps/web/src/shell/Account.tsx",
  "apps/web/src/shell/AppShell.tsx",
  "apps/web/src/shell/Brand.tsx",
  "apps/web/src/shell/ErrorPage.tsx",
  "apps/web/src/shell/NotFoundPage.tsx",
  "apps/web/src/shell/Page.tsx",
];

test.each(shared)("convex and sql have the same %s", async (path) => {
  const [convex, sql] = await Promise.all(
    ["convex", "sql"].map((layer) =>
      Bun.file(join(defaultLayersRoot, layer, "files", path)).text(),
    ),
  );
  expect(sql).toBe(convex);
});
