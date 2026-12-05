import { expect, test } from "bun:test";
import * as ui from "@__PROJECT__/ui";
import { z } from "zod";

// Turbo builds Storybook before this test runs (apps/storybook/turbo.json).
const storyIndex = z.object({
  entries: z.record(
    z.string(),
    z.object({ title: z.string(), type: z.enum(["story", "docs"]) }),
  ),
});

// Components are the capitalized exports; cn and buttonVariants are not.
const components = Object.keys(ui).filter((name) => /^[A-Z]/.test(name));

test("the built Storybook has a story for every exported component", async () => {
  const index = storyIndex.parse(
    await Bun.file(new URL("../dist/index.json", import.meta.url)).json(),
  );
  const titles = new Set(
    Object.values(index.entries)
      .filter((entry) => entry.type === "story")
      .map((entry) => entry.title),
  );
  const missing = components.filter(
    (name) => !titles.has(`Components/${name}`),
  );
  expect(missing).toEqual([]);
});
