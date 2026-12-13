// The item store: the queries the API runs on `items`, each scoped to the
// owner, so no caller can read or change another user's item by id.

import { and, desc, eq } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { items } from "./schema";

/** An item as stored. `status` is whatever the caller stored. */
export type Item = {
  readonly id: string;
  readonly title: string;
  readonly status: string;
  readonly createdAt: Date;
};

export type ItemStore = {
  /** The owner's items, newest first. */
  readonly list: (ownerId: string) => Promise<Item[]>;
  /** Stores a new item for the owner and returns it. */
  readonly create: (
    ownerId: string,
    fields: { readonly title: string; readonly status: string },
  ) => Promise<Item>;
  /** Sets the status of the owner's item; null when they have none with `id`. */
  readonly setStatus: (
    ownerId: string,
    id: string,
    status: string,
  ) => Promise<Item | null>;
};

const columns = {
  id: items.id,
  title: items.title,
  status: items.status,
  createdAt: items.createdAt,
};

export function itemStore<Result extends PgQueryResultHKT>(
  db: PgDatabase<Result>,
): ItemStore {
  return {
    list: (ownerId) =>
      db
        .select(columns)
        .from(items)
        .where(eq(items.ownerId, ownerId))
        .orderBy(desc(items.createdAt)),
    create: async (ownerId, fields) => {
      const [item] = await db
        .insert(items)
        .values({ ownerId, ...fields })
        .returning(columns);
      if (item === undefined) throw new Error("The insert returned no row.");
      return item;
    },
    setStatus: async (ownerId, id, status) => {
      const [item] = await db
        .update(items)
        .set({ status })
        .where(and(eq(items.id, id), eq(items.ownerId, ownerId)))
        .returning(columns);
      return item ?? null;
    },
  };
}
