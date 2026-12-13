// The console reaches the service only through its HTTP API: it imports the
// UI kit and no other workspace, and the kit never imports the console.
import { expect, test } from "bun:test";
import { scanFixture } from "./fixture";
import { policy } from "./policy";

test.each([
  [
    "apps/console/src/a.ts",
    'import { x } from "@app/other";',
    "workspace_import",
  ],
  [
    "packages/ui/src/a.ts",
    'import { x } from "@app/console";',
    "workspace_import",
  ],
])("rejects %s: %s", (file, source, rule) => {
  const withOther = { ...policy, imports: { ...policy.imports, "apps/other": [] } };
  expect(scanFixture(withOther, { [file]: source })).toEqual([
    expect.objectContaining({ file, rule }),
  ]);
});
