// The database package imports no other workspace, so any stack can use it
// and another ORM layer can replace it; other workspaces reach it only
// through its entry and ./testing. `apps/x` stands in for any workspace
// allowed to import it.
import { expect, test } from "bun:test";
import { scanFixture } from "./fixture";
import { policy } from "./policy";

const withUser = {
  ...policy,
  imports: { ...policy.imports, "apps/x": ["packages/db"] },
};

test.each([
  ["packages/db/src/a.ts", 'import { x } from "@app/x";', "workspace_import"],
  [
    "apps/x/src/a.ts",
    'import { itemStore } from "@app/db/src/items";',
    "private_path",
  ],
])("rejects %s: %s", (file, source, rule) => {
  expect(scanFixture(withUser, { [file]: source })).toEqual([
    expect.objectContaining({ file, rule }),
  ]);
});

test("other workspaces may import the entry and ./testing", () => {
  const source = [
    'import { createDatabase } from "@app/db";',
    'import { createTestDatabase } from "@app/db/testing";',
  ].join("\n");
  expect(scanFixture(withUser, { "apps/x/src/a.ts": source })).toEqual([]);
});
