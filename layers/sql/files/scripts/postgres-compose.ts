// One Compose entry point for this checkout's Postgres, including
// destructive resets: `bun scripts/postgres-compose.ts <compose args>`.
// The project name and the port come from the checkout's path, so worktrees
// get their own container, volume and port.

import { createHash } from "node:crypto";
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = realpathSync(fileURLToPath(new URL("../", import.meta.url)));
const identity = createHash("sha256").update(root).digest("hex").slice(0, 12);
const project = `__PROJECT__-postgres-${identity}`;

/** __PROJECT_ENV___POSTGRES_PORT, else a port in 20000-29999 from the identity. */
function port(): number {
  const name = "__PROJECT_ENV___POSTGRES_PORT";
  const derived = 20_000 + (Number.parseInt(identity.slice(0, 8), 16) % 10_000);
  const value = Number(Bun.env[name] ?? derived);
  if (!Number.isInteger(value) || value < 1 || value > 65_535) {
    console.error(`${name} must be a port number between 1 and 65535.`);
    process.exit(2);
  }
  return value;
}

export const postgresPort = port();

/** Runs Compose against only this checkout's container and data volume. */
export async function compose(args: string[]): Promise<void> {
  const child = Bun.spawn(
    [
      "docker",
      "compose",
      "-p",
      project,
      "-f",
      `${root}/postgres/compose.yml`,
      ...args,
    ],
    {
      env: { ...Bun.env, POSTGRES_PORT: String(postgresPort) },
      stdout: "inherit",
      stderr: "inherit",
    },
  );
  if ((await child.exited) !== 0) {
    console.error(
      `docker compose ${args.join(" ")} failed for ${project}. Check that Docker runs and port ${postgresPort} is free (or set __PROJECT_ENV___POSTGRES_PORT).`,
    );
    process.exit(1);
  }
}

if (import.meta.main) await compose(Bun.argv.slice(2));
