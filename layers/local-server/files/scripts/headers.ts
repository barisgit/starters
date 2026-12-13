// The checks the linters lack (`bun run headers`, part of `bun run check`):
// every handwritten .ts, .tsx and .rs file opens with a comment saying what
// it owns, and a .rs file stays within 600 lines like a TypeScript file
// (Biome holds TypeScript; clippy has no file-length lint).
import { readFileSync } from "node:fs";
import { join } from "node:path";

const maxRsLines = 600;
const generated = new Set([
  "packages/native/index.d.ts",
  "packages/native/index.js",
]);
const skipped =
  /(^|\/)(node_modules|target|\.turbo|\.cache|\.worktrees|\.reference)\//;
const header = /^(?:\/\/|\/\*)/;

const root = join(import.meta.dir, "..");
const failures: string[] = [];
for (const path of new Bun.Glob("**/*.{ts,tsx,rs}").scanSync({ cwd: root })) {
  if (skipped.test(path) || generated.has(path)) continue;
  const text = readFileSync(join(root, path), "utf8");
  if (!header.test(text))
    failures.push(`${path}: no top-of-file comment saying what it owns`);
  const lines = text.split("\n").length - (text.endsWith("\n") ? 1 : 0);
  if (path.endsWith(".rs") && lines > maxRsLines)
    failures.push(
      `${path}: ${lines} lines (limit ${maxRsLines}); split the module`,
    );
}
for (const failure of failures) console.error(`headers: ${failure}`);
process.exitCode = failures.length > 0 ? 1 : 0;
