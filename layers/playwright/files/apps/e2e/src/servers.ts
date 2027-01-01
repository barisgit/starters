// Start the fake devices on this checkout's configured port, never real hardware.
const { __PROJECT_ENV___PORT: port = "8089" } = Bun.env;
export const baseURL = `http://127.0.0.1:${port}`;

export const servers = [
  {
    command: "bun run fake",
    url: `${baseURL}/`,
    // The app starts at the repo root, where Bun may load a different .env.
    // Its server lock must not share the dev server's cache.
    env: {
      __PROJECT_ENV___PORT: port,
      __PROJECT_ENV___CACHE: ".cache/playwright/server",
    },
    gracefulShutdown: { signal: "SIGINT", timeout: 10_000 },
  },
] as const;
