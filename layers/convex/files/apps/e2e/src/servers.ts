// The hosted stack Playwright starts for each run.
import { baseURL, server } from "./hosted";

export { baseURL };

const signInPage = `${baseURL}/sign-in`;

// The dev stack, or with E2E_SERVER=built the Bun server `bun run build`
// wrote, beside the local Convex backend.
const stacks = {
  dev: [
    {
      command: "bun run dev",
      url: signInPage,
      // Turbo forwards an interrupt to Convex and Vite; the default SIGKILL
      // would leave both running.
      gracefulShutdown: { signal: "SIGINT", timeout: 10_000 },
    },
  ],
  built: [
    {
      command: "bun run --cwd packages/backend dev",
      // Convex reports readiness on stderr.
      wait: { stderr: /Convex functions ready/ },
      gracefulShutdown: { signal: "SIGINT", timeout: 10_000 },
    },
    {
      command: "bun apps/web/.output/server/index.mjs",
      env: { PORT: "3000" },
      url: signInPage,
    },
  ],
} as const;

export const servers = stacks[server];
