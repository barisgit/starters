// Domain imports no other workspace; the journeys import no app.
import { expect, test } from "bun:test";
import { scanFixture } from "./fixture";
import { policy } from "./policy";

test.each([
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
])("rejects %s: %s", (file, source, rule) => {
  expect(scanFixture(policy, { [file]: source })).toEqual([
    expect.objectContaining({ file, rule }),
  ]);
});
