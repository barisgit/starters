// Journeys exercise the app through the browser, not workspace imports.
import { expect, test } from "bun:test";
import { scanFixture } from "./fixture";
import { policy } from "./policy";

test("Journeys exercise the app through the browser, not workspace imports.", () => {
  const file = "apps/e2e/journeys/a.ts";
  const source = 'import { x } from "@app/ui";';
  expect(scanFixture(policy, { [file]: source })).toEqual([
    expect.objectContaining({ file, rule: "workspace_import" }),
  ]);
});
