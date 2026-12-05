import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { policy } from "./policy";
import { scanRepository } from "./scan";

const workspaces = [
  "apps/web",
  "apps/e2e",
  "packages/backend",
  "packages/domain",
  "packages/ui",
];

/** Every fixture made, removed once the tests end. */
const fixtures: string[] = [];
afterAll(() => {
  for (const dir of fixtures) rmSync(dir, { recursive: true, force: true });
});

/** A project with this repository's workspaces plus `files`. */
function fixture(files: Readonly<Record<string, string>>): string {
  const root = mkdtempSync(join(tmpdir(), "conformance-"));
  fixtures.push(root);
  const all: Record<string, string> = {
    "package.json": JSON.stringify({ workspaces: ["apps/*", "packages/*"] }),
    ...Object.fromEntries(
      workspaces.map((dir) => [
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
  return root;
}

describe("workspace boundaries", () => {
  test("the repository keeps them", () => {
    expect(scanRepository(join(import.meta.dir, "../.."), policy)).toEqual([]);
  });

  test.each([
    [
      "apps/web/src/a.ts",
      'import { x } from "../../e2e/journeys/b";',
      "workspace_import",
    ],
    [
      "apps/e2e/journeys/a.ts",
      'import { x } from "@app/web/src/b";',
      "workspace_import",
    ],
    [
      "packages/ui/src/a.ts",
      'import { x } from "@app/domain";',
      "workspace_import",
    ],
    [
      "packages/backend/convex/a.ts",
      'export * from "@app/web/src/b";',
      "workspace_import",
    ],
    [
      "apps/web/src/a.ts",
      'import { x } from "@app/backend/convex/items";',
      "private_path",
    ],
    [
      "apps/web/src/a.ts",
      'const x = await import("../../../packages/backend/convex/env");',
      "private_path",
    ],
  ])("rejects %s: %s", (file, source, rule) => {
    expect(scanRepository(fixture({ [file]: source }), policy)).toEqual([
      expect.objectContaining({ file, rule }),
    ]);
  });

  test("accepts allowed imports and ignores comments", () => {
    const source = [
      'import { api } from "@app/backend/convex/_generated/api";',
      'import { itemStatuses } from "@app/domain";',
      'import { Button } from "@app/ui";',
      'import { z } from "zod";',
      '// import { x } from "@app/e2e";',
    ].join("\n");
    expect(
      scanRepository(fixture({ "apps/web/src/a.ts": source }), policy),
    ).toEqual([]);
  });

  test("a workspace missing from the policy is reported", () => {
    const root = fixture({
      "packages/extra/package.json": JSON.stringify({ name: "@app/extra" }),
    });
    expect(scanRepository(root, policy)).toEqual([
      expect.objectContaining({ rule: "unlisted_workspace" }),
    ]);
  });
});
