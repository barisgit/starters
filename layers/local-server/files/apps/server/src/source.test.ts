// The device source over the built addon: the driver's own devices by default,
// simulated ones with `--fake`, and the Rust checksum on both.
import { afterAll, expect, test } from "bun:test";
import * as addon from "@__PROJECT__/native";
import { loadEnv } from "@__PROJECT__/runtime/env";
import { removeTempDirs } from "@__PROJECT__/runtime/temp-dirs";
import { openSource } from "./source";

afterAll(removeTempDirs);
const env = loadEnv({ __PROJECT_ENV___CACHE: "/tmp/cache" });

test("the default source is the addon, its run log in the env's cache", async () => {
  const { driver, cache, fake } = await openSource(env, []);
  expect({ cache, fake }).toEqual({ cache: "/tmp/cache", fake: false });
  expect(driver.listDevices()).toEqual([]);
  expect(driver.crc32).toBe(addon.crc32);
});

test("--fake simulates devices over the addon's checksum, with a temp cache", async () => {
  const { driver, cache, fake } = await openSource(env, ["--fake"]);
  expect(fake).toBe(true);
  expect(cache).not.toBe("/tmp/cache");
  expect(driver.listDevices().map(({ id }) => id)).toEqual([
    "dev-1",
    "dev-2",
    "dev-3",
  ]);
  expect(driver.crc32).toBe(addon.crc32);
});
