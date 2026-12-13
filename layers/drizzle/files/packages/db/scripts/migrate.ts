// `bun run migrate`: applies the committed migrations in drizzle/ that the
// database at DATABASE_URL has not run yet. Safe to rerun.

import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { migrationsFolder } from "../src/migrations";

const { DATABASE_URL: url } = Bun.env;
if (url === undefined || url === "") {
  console.error(
    "DATABASE_URL is not set: point it at the database to migrate (postgres://...).",
  );
  process.exit(2);
}
// Postgres reports skipped `IF NOT EXISTS` steps as notices; they are noise here.
const client = postgres(url, { max: 1, onnotice: () => undefined });
try {
  await migrate(drizzle(client), { migrationsFolder });
  console.log("Database migrated.");
} finally {
  await client.end();
}
