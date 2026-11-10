import { expect, test } from "bun:test";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { layersOf, templates, variantsOf } from "../src/templates";

const layersRoot = join(import.meta.dir, "../templates");

test("every layer directory is used by a template and every used layer exists", async () => {
  const directories = (await readdir(layersRoot, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  const used = new Set<string>();
  for (const template of Object.values(templates))
    for (const flags of variantsOf(template))
      for (const layer of layersOf(template, flags)) used.add(layer);
  expect([...used].sort()).toEqual(directories);
});

test("every template starts with the baseline", () => {
  for (const template of Object.values(templates))
    expect(template.layers[0]).toBe("baseline");
});

test("variants cover every combination of flags", () => {
  expect(
    variantsOf({
      summary: "",
      layers: ["baseline"],
      flags: { a: { summary: "", layer: "a" }, b: { summary: "", layer: "b" } },
    }),
  ).toEqual([[], ["b"], ["a"], ["a", "b"]]);
});
