// `bun run selfhost:up`: starts the self-hosted Convex backend and dashboard
// (convex-selfhost/compose.yml) and points packages/backend/.env.local at them, so `bun run
// setup` and `bun run dev` use it instead of the CLI's local backend. Other
// lines of .env.local are kept, and an admin key that still matches is reused.

import { fileURLToPath } from "node:url";

const composeFile = fileURLToPath(
  new URL("../convex-selfhost/compose.yml", import.meta.url),
);
const envLocalPath = fileURLToPath(
  new URL("../packages/backend/.env.local", import.meta.url),
);

function port(name: string, fallback: number): number {
  const value = Number(Bun.env[name] ?? fallback);
  if (!Number.isInteger(value) || value < 1 || value > 65_535) {
    console.error(`${name} must be a port number.`);
    process.exit(2);
  }
  return value;
}

const backendPort = port("CONVEX_SELFHOST_PORT", 3210);
const sitePort = backendPort + 1;
const dashboardPort = port("CONVEX_SELFHOST_DASHBOARD_PORT", 6791);
const composeEnv = {
  ...Bun.env,
  CONVEX_SELFHOST_PORT: String(backendPort),
  CONVEX_SELFHOST_SITE_PORT: String(sitePort),
  CONVEX_SELFHOST_DASHBOARD_PORT: String(dashboardPort),
};

async function compose(args: string[]): Promise<string> {
  const child = Bun.spawn(["docker", "compose", "-f", composeFile, ...args], {
    env: composeEnv,
    stdout: "pipe",
    stderr: "inherit",
  });
  const output = await new Response(child.stdout).text();
  if ((await child.exited) !== 0) {
    console.error(
      `docker compose ${args.join(" ")} failed. Is Docker running? Rerun \`bun run selfhost:up\` once it is.`,
    );
    process.exit(1);
  }
  return output;
}

const envFile = Bun.file(envLocalPath);
const lines = (await envFile.exists())
  ? (await envFile.text()).split("\n")
  : [];
const current = (name: string) =>
  lines.find((line) => line.startsWith(`${name}=`))?.slice(name.length + 1);

const url = `http://127.0.0.1:${backendPort}`;
console.log(`Starting self-hosted Convex on ${url}...`);
await compose(["up", "-d", "--wait"]);

let adminKey = current("CONVEX_SELF_HOSTED_ADMIN_KEY");
if (adminKey === undefined || current("CONVEX_SELF_HOSTED_URL") !== url) {
  const generated = await compose([
    "exec",
    "-T",
    "backend",
    "./generate_admin_key.sh",
  ]);
  adminKey = generated.trim().split("\n").at(-1);
  if (adminKey === undefined || adminKey === "") {
    console.error("The backend printed no admin key.");
    process.exit(1);
  }
}

const values: Record<string, string> = {
  CONVEX_SELF_HOSTED_URL: url,
  CONVEX_SELF_HOSTED_ADMIN_KEY: adminKey,
  CONVEX_URL: url,
  CONVEX_SITE_URL: `http://127.0.0.1:${sitePort}`,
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
