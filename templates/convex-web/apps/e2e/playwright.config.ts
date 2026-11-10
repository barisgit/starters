import { defineConfig, devices } from "@playwright/test";

// Browser journeys against the local stack. `bun run dev` is reused when it
// is already running; otherwise Playwright starts it (after `bun run setup`).
export default defineConfig({
  testDir: "journeys",
  // Every journey signs up its own throwaway account, so they run side by side.
  fullyParallel: true,
  forbidOnly: true,
  reporter: "list",
  timeout: 60_000,
  // The dev server compiles modules on first request.
  expect: { timeout: 10_000 },
  use: {
    ...devices["Desktop Chrome"],
    // SITE_URL's origin: the session cookie belongs to it.
    baseURL: "http://localhost:3000",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "bun run dev",
    cwd: "../..",
    url: "http://localhost:3000/sign-in",
    reuseExistingServer: true,
    timeout: 120_000,
    // Turbo forwards an interrupt to Convex and Vite; the default SIGKILL
    // would leave both running.
    gracefulShutdown: { signal: "SIGINT", timeout: 10_000 },
  },
});
