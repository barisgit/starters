// The committed migrations match src/schema.ts: a schema change committed
// without `bun run generate` would reach no database, so diffing the schema
// against the last snapshot drizzle-kit wrote must find nothing.
import { expect, test } from "bun:test";
import { join } from "node:path";
import { generateDrizzleJson, generateMigration } from "drizzle-kit/api";
import config from "../drizzle.config";

const root = join(import.meta.dir, "..");

/** The snapshot of the newest migration in drizzle-kit's journal. */
async function lastSnapshot(out: string) {
  const journal: { entries: { idx: number }[] } = await Bun.file(
    join(out, "meta/_journal.json"),
  ).json();
  const last = journal.entries.at(-1);
  if (last === undefined) throw new Error(`No migrations in ${out}`);
  const name = `${String(last.idx).padStart(4, "0")}_snapshot.json`;
  return Bun.file(join(out, "meta", name)).json();
}

test("the committed migrations match src/schema.ts", async () => {
  if (typeof config.schema !== "string" || config.out === undefined)
    throw new Error("drizzle.config.ts names one schema file and an out dir");
  const previous = await lastSnapshot(join(root, config.out));
  const schema = await import(join(root, config.schema));
  const current = generateDrizzleJson(schema, previous.id);
  expect(await generateMigration(previous, current)).toEqual([]);
});
