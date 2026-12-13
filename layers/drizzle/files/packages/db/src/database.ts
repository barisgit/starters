// The database a server opens: the item store and Better Auth's storage over
// one connection pool. `databaseOf` builds the same shape over any Drizzle
// Postgres database, so tests get it on PGlite (testing.ts).

import type { BetterAuthOptions } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { type ItemStore, itemStore } from "./items";
import { authTables } from "./schema";

export type Database = {
  readonly items: ItemStore;
  /** Better Auth's `database` option: its tables in this database. */
  readonly auth: NonNullable<BetterAuthOptions["database"]>;
  /** Ends the connections; the process can then exit. */
  readonly close: () => Promise<void>;
};

export function databaseOf<Result extends PgQueryResultHKT>(
  db: PgDatabase<Result>,
  close: () => Promise<void>,
): Database {
  return {
    items: itemStore(db),
    auth: drizzleAdapter(db, { provider: "pg", schema: authTables }),
    close,
  };
}

/** Opens the database at `url` (`postgres://...`), migrated beforehand. */
export function createDatabase(url: string): Database {
  const client = postgres(url);
  return databaseOf(drizzle(client), () => client.end());
}
