# Drizzle: Postgres schema, migrations and stores in packages/db

`packages/db` (`@__PROJECT__/db`) owns the Postgres schema, its committed
migrations and the queries other workspaces run, through Drizzle ORM over
postgres.js. Its tests, and other workspaces' tests, run on PGlite (Postgres
in WebAssembly), so `bun run check` needs no database server. Items is the
example store.

## Layout

```text
packages/db/
  src/schema.ts         every table: Better Auth's (user, session, account, verification) and items
  src/items.ts          ItemStore: the item queries, each scoped to an owner
  src/database.ts       createDatabase(url): the stores and Better Auth's `database` value over one pool
  src/index.ts          the public entry: createDatabase, Database, Item, ItemStore
  src/testing.ts        ./testing: createTestDatabase(), a migrated in-memory PGlite database
  src/migrations.ts     where the migrations live, for every migrator
  scripts/migrate.ts    `bun run migrate`: applies pending migrations to DATABASE_URL
  drizzle/              migrations and snapshots written by drizzle-kit; committed
  drizzle.config.ts     drizzle-kit settings (no credentials: generating needs no database)
  test/                 the stores and Better Auth on PGlite; migrations match the schema
test/conformance/       policy entry for packages/db and its test
```

## Commands

Run from `packages/db` (or `bun run --cwd packages/db <script>`).

| Command | What it does |
|---|---|
| `bun run generate` | Diff `src/schema.ts` against the last snapshot and write the next migration to `drizzle/`. |
| `bun run migrate` | Apply pending migrations to `DATABASE_URL`. Safe to rerun. |
| `bun test` | Store and auth tests on PGlite, and the check that `drizzle/` matches the schema. |

## Rules

- The package is the ORM's boundary: other workspaces import only its entry
  (`createDatabase`, `Database`, the store types) and `./testing`, never
  `drizzle-orm` tables or `src/*` (`test/conformance/drizzle-conformance.test.ts`).
  Reason: another ORM layer can replace this one by exporting the same names.
- A store is a set of named queries (`ItemStore`), not a query builder handed
  out. Each takes the owner and scopes by it in SQL (`where id = ? and
  owner_id = ?`), so no caller can forget the ownership check; "not yours" and
  "missing" both return null.
- The package imports no other workspace. Closed sets such as an item's
  status are `text` here and validated by the caller's schemas before they
  are stored and after they are read.
- Every schema change is a migration: change `src/schema.ts`, run
  `bun run generate`, read the SQL, commit both. Never edit an applied
  migration; write the next one. `test/migrations.test.ts` fails while the
  schema and `drizzle/` disagree.
- Migrations run as their own step (`bun run migrate`), never when a server
  starts: two instances starting at once would race, and a deploy should fail
  before traffic moves, not after.
- Timestamps are `timestamp with time zone`; ids are `uuid` with
  `defaultRandom()` for the project's own records and Better Auth's text ids
  for its tables. Column names are snake_case, set explicitly.
- The auth tables match what Better Auth's core needs. A Better Auth plugin
  that adds a table or column adds it in `schema.ts` and `authTables`, then a
  migration; `test/database.test.ts` signs a user up and in on them.
- Read `DATABASE_URL` only in the entry point that opens the database (the
  migrate script here, the server's env module elsewhere) and pass the URL to
  `createDatabase`.

## The example: items

1. `schema.ts`: `items` with `owner_id` referencing `user.id` (deleting a
   user deletes their items), `title`, `status` as text, `created_at`, and an
   index on `(owner_id, created_at)` for the owner's newest-first list.
2. `items.ts`: `list(ownerId)`, `create(ownerId, { title, status })`,
   `setStatus(ownerId, id, status)`, which returns null for another owner's
   item.
3. `database.ts`: `databaseOf(db, close)` builds `{ items, auth, close }`
   over any Drizzle Postgres database; `createDatabase(url)` over postgres.js,
   `createTestDatabase()` over PGlite.
4. `test/database.test.ts`: two users signed up through Better Auth, each
   seeing only their items; only the owner changes a status.

A new record adds a table, a migration, a store in `src/<record>.ts`, a field
on `Database`, and its tests.

## Mistakes to avoid

- Editing a migration that already ran somewhere; the database keeps the old
  one and never runs the edit.
- A schema change without `bun run generate`; the test fails, and the
  database would never get the change.
- Exporting a table or the Drizzle instance so another workspace can build
  its own query; add a named store function instead.
- A query that filters by id alone where the row belongs to a user.
- Migrating from the server's startup.
- Importing `./testing` (PGlite) from runtime code; it is for tests.

## Remove

Remove the `sql` layer first if present; it requires this one.

1. Delete `packages/db/`, `test/conformance/drizzle-conformance.test.ts` and
   `docs/layers/drizzle.md`.
2. Undo the merges: the `packages/db` entry and surface in
   `test/conformance/policy.json`, and in `biome.json` the
   `!!packages/db/drizzle` exclusion and the `packages/db/scripts/**`
   override.
3. Remove this layer's line from `AGENTS.md` and `drizzle` from
   `starters.layers` in `package.json`, then `bun install` and
   `bun run check`.
