import { expect, test } from "bun:test";
import { defaultLayersRoot } from "../src/commands";
import { type Layer, loadRegistry, parseLayer } from "../src/layers";
import {
  allUpTo,
  combinationsOf,
  optionalLayers,
  variantsOf,
} from "../src/variants";

test("the repository matrix covers local apps with and without Rust and browser tests", async () => {
  const registry = await loadRegistry(defaultLayersRoot);
  const { coverage, variants } = variantsOf(registry);
  expect(coverage).toBe("pairwise");
  expect(
    variants.some((set) => set.includes("playwright") && !set.includes("rust")),
  ).toBe(true);
  const combinations = combinationsOf(registry);
  for (const native of [true, false])
    for (const browser of [true, false])
      expect(
        combinations.some(
          (set) =>
            set.includes("bun-app") &&
            set.includes("rust") === native &&
            set.includes("playwright") === browser,
        ),
      ).toBe(true);
  const joined = combinations.map((variant) => variant.join(","));
  expect(joined).toContain(
    "baseline,rust,typescript,turbo,web,bun-app,local-server,cli",
  );
  expect(joined).toContain("baseline,rust,moon,rust-lib,rust-cli");
  expect(joined).toContain(
    "baseline,rust,moon,rust-lib,typescript,moon-bun,web,rust-service",
  );
});

function layer(name: string, provides: string[], requires: string[]): Layer {
  return parseLayer(
    { name, tier: "supported", provides, requires },
    name,
    `/${name}`,
    name,
  );
}

test("beyond the threshold, every feasible pair state is covered", () => {
  const flags = Array.from({ length: 6 }, (_, index) => `f${index}`);
  const registry = new Map(
    [
      layer("root", ["root"], []),
      // f0 and f1 conflict, so the pair state (on, on) is infeasible.
      ...flags.map((name, index) =>
        layer(name, index < 2 ? [name, "x"] : [name], ["root"]),
      ),
    ].map((entry) => [entry.name, entry]),
  );
  const combinations = combinationsOf(registry);
  expect(combinations.length).toBeGreaterThan(allUpTo);
  const { coverage, variants } = variantsOf(registry);
  expect(coverage).toBe("pairwise");
  expect(variants.length).toBeLessThan(combinations.length);
  const optional = optionalLayers(combinations);
  const state = (set: readonly string[], a: string, b: string) =>
    `${set.includes(a)},${set.includes(b)}`;
  for (const a of optional)
    for (const b of optional.filter((name) => name > a)) {
      const feasible = new Set(combinations.map((set) => state(set, a, b)));
      const covered = new Set(variants.map((set) => state(set, a, b)));
      expect(covered).toEqual(feasible);
    }
});
