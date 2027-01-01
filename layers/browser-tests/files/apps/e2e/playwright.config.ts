// Every journey owns its stack: a running server may belong to another checkout.
import { defineConfig, devices } from "@playwright/test";
import { baseURL, servers } from "./src/servers";

export default defineConfig({
  testDir: "journeys",
  fullyParallel: true,
  forbidOnly: true,
  reporter: "list",
  timeout: 60_000,
  // The dev server compiles modules on first request.
  expect: { timeout: 10_000 },
  use: {
    ...devices["Desktop Chrome"],
    baseURL,
    trace: "retain-on-failure",
  },
  webServer: servers.map((options) => ({
    ...options,
    cwd: "../..",
    reuseExistingServer: false,
    timeout: 120_000,
  })),
});
