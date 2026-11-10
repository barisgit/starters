import { expect, test } from "bun:test";
import { itemStatuses, itemStatusIds, parseItemTitle } from "./items";

test("every status names a label and a next status in the registry", () => {
  for (const id of itemStatusIds) {
    expect(itemStatuses[id].label).not.toBe("");
    expect(itemStatusIds).toContain(itemStatuses[id].next);
  }
});

test("titles are trimmed and bounded", () => {
  expect(parseItemTitle("  Buy milk ")).toEqual({
    ok: true,
    title: "Buy milk",
  });
  expect(parseItemTitle("   ").ok).toBe(false);
  expect(parseItemTitle("x".repeat(201)).ok).toBe(false);
});
