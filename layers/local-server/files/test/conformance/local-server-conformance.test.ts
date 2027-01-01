// Only the server loads the native addon: core sees it as a Driver, and the
// addon imports no other workspace.
import { expect, test } from "bun:test";
import { scanFixture } from "./fixture";
import { policy } from "./policy";

test.each([
  ["packages/core/src/a.ts", "@app/native"],
  ["packages/contract/src/a.ts", "@app/native"],
  ["packages/native/src/a.ts", "@app/core/driver"],
])("rejects %s importing %s", (file, specifier) => {
  expect(
    scanFixture(policy, { [file]: `import { x } from "${specifier}";` }),
  ).toEqual([expect.objectContaining({ file, rule: "workspace_import" })]);
});
