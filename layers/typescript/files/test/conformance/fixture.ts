// Fixture projects for the boundary tests: a temporary repository with the
// policy's workspaces plus the given files, removed when the tests end.
import { afterAll } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { type BoundaryPolicy, scanRepository, type Violation } from "./scan";

const fixtures: string[] = [];
afterAll(() => {
  for (const dir of fixtures) rmSync(dir, { recursive: true, force: true });
});

/** Scans a project with `policy`'s workspaces (named `@app/<dir>`) plus `files`. */
export function scanFixture(
  policy: BoundaryPolicy,
  files: Readonly<Record<string, string>>,
): Violation[] {
  const root = mkdtempSync(join(tmpdir(), "conformance-"));
  fixtures.push(root);
  const all: Record<string, string> = {
    "package.json": JSON.stringify({ workspaces: ["apps/*", "packages/*"] }),
    ...Object.fromEntries(
      Object.keys(policy.imports).map((dir) => [
        `${dir}/package.json`,
        JSON.stringify({ name: `@app/${dir.split("/")[1]}` }),
      ]),
    ),
    ...files,
  };
  for (const [path, source] of Object.entries(all)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), source);
  }
  return scanRepository(root, policy);
}
