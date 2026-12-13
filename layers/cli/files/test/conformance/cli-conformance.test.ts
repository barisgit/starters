// The CLI reaches the server over HTTP: it imports the contract and runtime
// only, never core, the native addon or the server's sources.
import { expect, test } from "bun:test";
import { scanFixture } from "./fixture";
import { policy } from "./policy";

test.each([
  ["apps/cli/src/a.ts", 'import { router } from "@app/core/router";'],
  ["apps/cli/src/a.ts", 'import * as addon from "@app/native";'],
  ["apps/cli/src/a.ts", 'import { x } from "../../server/src/main";'],
])("rejects %s: %s", (file, source) => {
  expect(scanFixture(policy, { [file]: source })).toEqual([
    expect.objectContaining({ file, rule: "workspace_import" }),
  ]);
});

test("the CLI may import the contract and runtime", () => {
  const source = [
    'import { contract } from "@app/contract";',
    'import { loadEnv } from "@app/runtime/env";',
  ].join("\n");
  expect(scanFixture(policy, { "apps/cli/src/a.ts": source })).toEqual([]);
});
