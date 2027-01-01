// A journey must not run against another checkout.
import { expect, test } from "bun:test";
import config from "../playwright.config";

test("journeys own their servers rather than reuse another checkout's", () => {
  const servers = [config.webServer ?? []].flat();
  expect(servers.length).toBeGreaterThan(0);
  for (const server of servers)
    expect(server).toMatchObject({ reuseExistingServer: false });
});
