// Storybook renders packages/ui alone: it may import the ui package and no
// other workspace, and the stories in packages/ui import only the package's
// own sources.
import { expect, test } from "bun:test";
import { scanFixture } from "./fixture";
import { policy } from "./policy";

// Another workspace for the stories to reach for.
const withExtra = {
  ...policy,
  imports: { ...policy.imports, "packages/extra": [] },
};

test("Storybook may import the ui package", () => {
  expect(
    scanFixture(policy, {
      "apps/storybook/test/a.ts":
        'import { Button } from "@app/ui";\nimport "@app/ui/styles.css";',
    }),
  ).toEqual([]);
});

test.each([
  ["apps/storybook/test/a.ts", 'import { x } from "@app/extra";'],
  ["packages/ui/stories/a.stories.tsx", 'import { x } from "@app/storybook";'],
  ["packages/ui/stories/a.stories.tsx", 'import { x } from "@app/extra";'],
])("rejects %s: %s", (file, source) => {
  expect(scanFixture(withExtra, { [file]: source })).toEqual([
    expect.objectContaining({ file, rule: "workspace_import" }),
  ]);
});
