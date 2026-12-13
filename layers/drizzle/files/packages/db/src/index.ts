// The database package: what other workspaces may use. Another ORM layer
// replacing this one exports the same names; tests use ./testing.

export { createDatabase, type Database } from "./database";
export type { Item, ItemStore } from "./items";
