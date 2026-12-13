// For other workspaces' tests: a fresh, migrated database in memory on
// PGlite (Postgres compiled to WebAssembly), so tests need no server.

import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { type Database, databaseOf } from "./database";
import { migrationsFolder } from "./migrations";

/** An empty database with every migration applied; close it after the test. */
export async function createTestDatabase(): Promise<Database> {
  const client = new PGlite();
  const db = drizzle(client);
  try {
    await migrate(db, { migrationsFolder });
  } catch (error) {
    await client.close();
    throw error;
  }
  return databaseOf(db, () => client.close());
}
