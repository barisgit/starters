// The shown device: `?item=` read and written, and the fallback to the first.
import { expect, test } from "bun:test";
import { DeviceId } from "@__PROJECT__/contract";
import { itemFromUrl, shownOf, urlWithItem } from "./selection";

const one = DeviceId.parse("dev-1");
const two = DeviceId.parse("dev-2");
const all = [{ id: one }, { id: two }];

test("the item parameter is read as a device id; none or an invalid one is null", () => {
  expect(itemFromUrl("?item=dev-2")).toBe(two);
  expect(itemFromUrl("")).toBeNull();
  expect(itemFromUrl("?item=")).toBeNull();
  expect(itemFromUrl("?item=Not%20an%20id")).toBeNull();
});

test("writing the item keeps the path, other parameters and the hash", () => {
  expect(urlWithItem("http://127.0.0.1:8089/", one)).toBe(
    "http://127.0.0.1:8089/?item=dev-1",
  );
  expect(urlWithItem("http://h/x?y=1&item=old#top", two)).toBe(
    "http://h/x?y=1&item=dev-2#top",
  );
});

test("the picked device is shown while listed, else the first; none when empty", () => {
  expect(shownOf(two, all)?.id).toBe(two);
  expect(shownOf(null, all)?.id).toBe(one);
  expect(shownOf(DeviceId.parse("dev-9"), all)?.id).toBe(one);
  expect(shownOf(one, [])).toBeNull();
});
