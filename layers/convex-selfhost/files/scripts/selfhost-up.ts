// `bun run selfhost:up`: starts the self-hosted Convex backend and dashboard
// (convex-selfhost/compose.yml) and points packages/backend/.env.local at them, so `bun run
// setup` and `bun run dev` use it instead of the CLI's local backend. Other
// lines of .env.local are kept; the admin key comes from the running instance.

import { fileURLToPath } from "node:url";
import { backendPort, compose, dashboardPort } from "./selfhost-compose";

const envLocalPath = fileURLToPath(
  new URL("../packages/backend/.env.local", import.meta.url),
);

const sitePort = backendPort + 1;

const envFile = Bun.file(envLocalPath);
const lines = (await envFile.exists())
  ? (await envFile.text()).split("\n")
  : [];
const url = `http://127.0.0.1:${backendPort}`;
console.log(`Starting self-hosted Convex on ${url}...`);
await compose(["up", "-d", "--wait"]);

const generated = await compose(
  ["exec", "-T", "backend", "./generate_admin_key.sh"],
  "capture",
);
const adminKey = generated.trim().split("\n").at(-1);
if (adminKey === undefined || adminKey === "") {
  console.error("The backend printed no admin key.");
  process.exit(1);
}

const values: Record<string, string> = {
  CONVEX_SELF_HOSTED_URL: url,
  CONVEX_SELF_HOSTED_ADMIN_KEY: adminKey,
  CONVEX_URL: url,
  CONVEX_SITE_URL: `http://127.0.0.1:${sitePort}`,
  // Convex dev rewrites CONVEX_SITE_URL from the container's internal origin.
  // Keep the host-published URL under a name the CLI does not manage.
  CONVEX_SITE_URL_SELFHOST: `http://127.0.0.1:${sitePort}`,
};
// CONVEX_DEPLOYMENT names the CLI's local backend; the CLI refuses both.
const managed = new Set([...Object.keys(values), "CONVEX_DEPLOYMENT"]);
const kept = lines.filter(
  (line) => line.trim() !== "" && !managed.has(line.split("=")[0] ?? ""),
);
await Bun.write(
  envLocalPath,
  `${[...kept, ...Object.entries(values).map(([name, value]) => `${name}=${value}`)].join("\n")}\n`,
);

console.log(
  `Self-hosted Convex is up.\n  backend:   ${url}\n  dashboard: http://127.0.0.1:${dashboardPort} (admin key in packages/backend/.env.local)\nNext: bun run setup, then bun run dev.`,
);
