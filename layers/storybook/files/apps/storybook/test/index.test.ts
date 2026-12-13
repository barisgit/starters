import * as ui from "@__PROJECT__/ui";
import { expect, test } from "bun:test";
import { z } from "zod";

// Turbo builds Storybook before this test runs (apps/storybook/turbo.json).
const storyIndex = z.object({
  entries: z.record(
    z.string(),
    z.object({ title: z.string(), type: z.enum(["story", "docs"]) }),
  ),
});

// Components are the capitalized exports; cn, createToasts and showError are
// not. A compound's parts are shown in its root's story (Components/Menu).
const compoundParts = new Set([
  "MenuContent",
  "MenuItem",
  "MenuLabel",
  "MenuRadioGroup",
  "MenuRadioItem",
  "MenuTrigger",
  "PopoverContent",
  "PopoverTrigger",
  "RadioCard",
]);
const components = Object.keys(ui).filter(
  (name) => /^[A-Z]/.test(name) && !compoundParts.has(name),
);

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
