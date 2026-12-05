import { afterAll, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { policy } from "./policy";
import { scanRepository } from "./scan";

// Storybook renders packages/ui alone: it may import the ui package and no
// other workspace, and the stories in packages/ui import only the package's
// own sources.

const fixtures: string[] = [];
afterAll(() => {
  for (const dir of fixtures) rmSync(dir, { recursive: true, force: true });
});

function scan(file: string, source: string) {
  const root = mkdtempSync(join(tmpdir(), "conformance-storybook-"));
  fixtures.push(root);
  const files: Record<string, string> = {
    "package.json": JSON.stringify({ workspaces: ["apps/*", "packages/*"] }),
    ...Object.fromEntries(
      Object.keys(policy.imports).map((dir) => [
        `${dir}/package.json`,
        JSON.stringify({ name: `@app/${dir.split("/")[1]}` }),
      ]),
    ),
    [file]: source,
  };
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return scanRepository(root, policy);
}

test("Storybook may import the ui package", () => {
  expect(
    scan(
      "apps/storybook/test/a.ts",
      'import { Button } from "@app/ui";\nimport "@app/ui/styles.css";',
    ),
  ).toEqual([]);
});

test.each([
  ["apps/storybook/test/a.ts", 'import { x } from "@app/domain";'],
  ["apps/storybook/test/a.ts", 'import { x } from "@app/web/src/router";'],
  ["packages/ui/stories/a.stories.tsx", 'import { x } from "@app/storybook";'],
  ["packages/ui/stories/a.stories.tsx", 'import { x } from "@app/domain";'],
])("rejects %s: %s", (file, source) => {
  expect(scan(file, source)).toEqual([
    expect.objectContaining({ file, rule: "workspace_import" }),
  ]);
});
