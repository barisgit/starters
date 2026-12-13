// One Compose entry point for this checkout, including destructive resets.
import { createHash } from "node:crypto";
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = realpathSync(fileURLToPath(new URL("../", import.meta.url)));
const identity = createHash("sha256").update(root).digest("hex").slice(0, 12);
const project = `__PROJECT__-convex-${identity}`;

function port(name: string, fallback: number, max = 65_535): number {
  const value = Number(Bun.env[name] ?? fallback);
  if (!Number.isInteger(value) || value < 1 || value > max) {
    console.error(`${name} must be a port number between 1 and ${max}.`);
    process.exit(2);
  }
  return value;
}

export const backendPort = port("CONVEX_SELFHOST_PORT", 3210, 65_534);
export const dashboardPort = port("CONVEX_SELFHOST_DASHBOARD_PORT", 6791);

/** Runs Compose against only this checkout's containers and data volume. */
export async function compose(
  args: string[],
  output: "capture" | "inherit" = "inherit",
): Promise<string> {
  const child = Bun.spawn(
    [
      "docker",
      "compose",
      "-p",
      project,
      "-f",
      `${root}/convex-selfhost/compose.yml`,
      ...args,
    ],
    {
      env: {
        ...Bun.env,
        CONVEX_SELFHOST_PORT: String(backendPort),
        CONVEX_SELFHOST_SITE_PORT: String(backendPort + 1),
        CONVEX_SELFHOST_DASHBOARD_PORT: String(dashboardPort),
      },
      stdout: output === "capture" ? "pipe" : "inherit",
      stderr: "inherit",
    },
  );
  const text =
    output === "capture" ? await new Response(child.stdout).text() : "";
  if ((await child.exited) !== 0) {
    console.error(
      `docker compose ${args.join(" ")} failed for ${project}. Check Docker and port availability.`,
    );
    process.exit(1);
  }
  return text;
}

if (import.meta.main) await compose(Bun.argv.slice(2));
