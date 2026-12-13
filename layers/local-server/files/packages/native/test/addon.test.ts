// The built addon as the server loads it: the checksum the probe relies on,
// and the empty device list of a project without a driver.
import { expect, test } from "bun:test";
import { crc32, listDevices, readInfo } from "../index.js";

test("crc32 gives the standard check value and continues across blocks", () => {
  const data = Buffer.from("123456789");
  expect(crc32(data)).toBe(0xcbf43926);
  expect(crc32(data.subarray(4), crc32(data.subarray(0, 4)))).toBe(0xcbf43926);
});

test("without a driver no device is listed and a read is refused", async () => {
  expect(listDevices()).toEqual([]);
  await expect(readInfo("dev-1")).rejects.toThrow("no driver");
});
