// The web app reaches the backend only through its generated Convex API;
// domain imports no other workspace; the journeys import no app.
import { expect, test } from "bun:test";
import { scanFixture } from "./fixture";
import { policy } from "./policy";

test.each([
  [
    "apps/web/src/a.ts",
    'import { x } from "../../e2e/journeys/b";',
    "workspace_import",
  ],
  [
    "apps/e2e/journeys/a.ts",
    'import { x } from "@app/web/src/b";',
    "workspace_import",
  ],
  [
    "packages/domain/src/a.ts",
    'import { x } from "@app/ui";',
    "workspace_import",
  ],
  [
    "packages/backend/convex/a.ts",
    'export * from "@app/web/src/b";',
    "workspace_import",
  ],
  [
    "apps/web/src/a.ts",
    'import { x } from "@app/backend/convex/items";',
    "private_path",
  ],
])("rejects %s: %s", (file, source, rule) => {
  expect(scanFixture(policy, { [file]: source })).toEqual([
    expect.objectContaining({ file, rule }),
  ]);
});

test("the web app may import the generated API, domain and ui", () => {
  const source = [
    'import { api } from "@app/backend/convex/_generated/api";',
    'import { itemStatuses } from "@app/domain";',
    'import { Button } from "@app/ui";',
  ].join("\n");
  expect(scanFixture(policy, { "apps/web/src/a.ts": source })).toEqual([]);
});
