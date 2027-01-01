// The hosted stack Playwright starts for each run.
import { baseURL, server } from "./hosted";

export { baseURL };

// The dev server, or with E2E_SERVER=built the Bun server `bun run build`
// wrote, which is what deploys, with the same .env.local.
const commands = {
  dev: "bun run dev",
  built: "bun --env-file=.env.local apps/web/.output/server/index.mjs",
} as const;

export const servers = [
  {
    command: commands[server],
    env: { PORT: "3000" },
    url: `${baseURL}/sign-in`,
    // Turbo forwards an interrupt to Vite; SIGKILL would leave it running.
    gracefulShutdown: { signal: "SIGINT", timeout: 10_000 },
  },
] as const;
