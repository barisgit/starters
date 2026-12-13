import { defineConfig, devices } from "@playwright/test";

// The dev server, or with E2E_SERVER=built the server `bun run build` wrote,
// which is what deploys, with the same .env.local. Bun runs it, as it runs
// every script here (`bunx --bun` makes `node` Bun too); deployed, Node does.
const commands = {
  dev: "bun run dev",
  built: "bun --env-file=.env.local apps/web/.output/server/index.mjs",
} as const;

// biome-ignore lint/style/noProcessEnv: the journeys' one setting, read where Playwright starts
const { E2E_SERVER } = process.env;
const server = E2E_SERVER === "built" ? "built" : "dev";

// Browser journeys start this checkout's stack (after `bun run setup`).
// Never reuse :3000: it may belong to a different checkout.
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
  webServer: [
    {
      command: commands[server],
      cwd: "../..",
      env: { PORT: "3000" },
      url: "http://localhost:3000/sign-in",
      reuseExistingServer: false,
      timeout: 120_000,
      // Turbo forwards an interrupt to Vite; the default SIGKILL would leave
      // it running.
      gracefulShutdown: { signal: "SIGINT", timeout: 10_000 },
    },
  ],
});
