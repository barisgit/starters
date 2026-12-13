// The committed migrations match src/schema.ts: a schema change committed
// without `bun run generate` would reach no database, so generating into a
// copy of drizzle/ must find nothing to write.
import { afterAll, expect, test } from "bun:test";
import { cp, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";

const root = join(import.meta.dir, "..");
const scratch = await mkdtemp(join(tmpdir(), "migrations-"));
afterAll(() => rm(scratch, { recursive: true, force: true }));

test("the committed migrations match src/schema.ts", async () => {
  await cp(join(root, "drizzle"), scratch, { recursive: true });
  const before = (await readdir(scratch, { recursive: true })).sort();
  const child = Bun.spawn(
    [
      "bunx",
      "drizzle-kit",
      "generate",
      "--dialect=postgresql",
      "--schema=./src/schema.ts",
      // drizzle-kit prefixes `./` to the path, so it must be relative.
      `--out=${relative(root, scratch)}`,
    ],
    { cwd: root, stdout: "pipe", stderr: "pipe" },
  );
  const [stdout, stderr] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  // drizzle-kit exits 0 on some failures; its message is the evidence.
  expect(`${stdout}${stderr}`).toContain("No schema changes");
  expect((await readdir(scratch, { recursive: true })).sort()).toEqual(before);
}, 30_000);
