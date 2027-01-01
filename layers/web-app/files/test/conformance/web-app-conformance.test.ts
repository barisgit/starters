// Domain imports no other workspace.
import { expect, test } from "bun:test";
import { scanFixture } from "./fixture";
import { policy } from "./policy";

test("Domain imports no other workspace.", () => {
  const file = "packages/domain/src/a.ts";
  const source = 'import { x } from "@app/ui";';
  expect(scanFixture(policy, { [file]: source })).toEqual([
    expect.objectContaining({ file, rule: "workspace_import" }),
  ]);
});
