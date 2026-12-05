import { expect, test } from "bun:test";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import {
  coverageOf,
  layersOf,
  pairwiseFrom,
  type TemplateDefinition,
  templates,
  variantsOf,
} from "../src/templates";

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

function withFlags(count: number): TemplateDefinition {
  const names = Array.from({ length: count }, (_, index) => `f${index}`);
  return {
    summary: "",
    layers: ["baseline"],
    flags: Object.fromEntries(
      names.map((name) => [name, { summary: "", layer: name }]),
    ),
  };
}

test("below the pairwise threshold, variants are every combination", () => {
  expect(variantsOf(withFlags(2))).toEqual([[], ["f1"], ["f0"], ["f0", "f1"]]);
  expect(variantsOf(withFlags(pairwiseFrom - 1))).toHaveLength(
    2 ** (pairwiseFrom - 1),
  );
  expect(coverageOf(withFlags(pairwiseFrom - 1))).toBe("all");
});

test.each([4, 5, 8, 9, 16])(
  "%i flags: every pair of flags is checked in all four on/off states",
  (count) => {
    const template = withFlags(count);
    const variants = variantsOf(template);
    const flags = Object.keys(template.flags);
    expect(coverageOf(template)).toBe("pairwise");
    expect(variants.length).toBe(2 + 2 * Math.ceil(Math.log2(count)));
    for (const a of flags)
      for (const b of flags.filter((flag) => flag > a))
        for (const [onA, onB] of [
          [false, false],
          [false, true],
          [true, false],
          [true, true],
        ])
          expect(
            variants.some(
              (variant) =>
                variant.includes(a) === onA && variant.includes(b) === onB,
            ),
          ).toBe(true);
  },
);
