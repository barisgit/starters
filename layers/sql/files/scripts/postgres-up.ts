// `bun run postgres:up` (and the first step of `bun run setup`): starts this
// checkout's Postgres, waits until it accepts connections, and writes
// .env.local at the repository root, which the server and the migrations
// read. DATABASE_URL follows the running container; SITE_URL and
// BETTER_AUTH_SECRET are written once and kept, so sessions survive a rerun.
// Other lines are kept.

import { fileURLToPath } from "node:url";
import { compose, postgresPort } from "./postgres-compose";

const envPath = fileURLToPath(new URL("../.env.local", import.meta.url));

await compose(["up", "-d", "--wait"]);

const file = Bun.file(envPath);
const text = (await file.exists()) ? await file.text() : "";
const lines = text === "" ? [] : text.replace(/\n+$/, "").split("\n");
/** The variable a line assigns, as Bun reads it: `export` and spaces allowed. */
const nameOf = (line: string) =>
  (line.split("=")[0] ?? "").replace(/^\s*export\s+/, "").trim();
const secret = () =>
  Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64");

const databaseUrl = `postgres://postgres:postgres@127.0.0.1:${postgresPort}/__PROJECT__`;
/** Written when missing; DATABASE_URL is also rewritten to follow the port. */
const defaults: Record<string, () => string> = {
  DATABASE_URL: () => databaseUrl,
  SITE_URL: () => "http://localhost:3000",
  BETTER_AUTH_SECRET: secret,
};
const kept = lines.map((line) =>
  nameOf(line) === "DATABASE_URL" ? `DATABASE_URL=${databaseUrl}` : line,
);
const added = Object.entries(defaults)
  .filter(([name]) => !kept.some((line) => nameOf(line) === name))
  .map(([name, value]) => `${name}=${value()}`);
const next = [...kept, ...added];
await Bun.write(envPath, `${next.join("\n")}\n`);

console.log(
  `Postgres is up on 127.0.0.1:${postgresPort}; .env.local points DATABASE_URL at it.`,
);
