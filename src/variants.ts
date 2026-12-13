// The combinations `bun run check:templates` generates. Every combination of
// supported layers that `bun run new` accepts must pass its project's check;
// beyond `allUpTo` combinations, a pairwise cover stands in for every
// combination, whose number roughly doubles with each layer.

import { type Layer, plan, type Registry } from "./layers";

/** Up to this many combinations the check runs them all; beyond, pairs. */
export const allUpTo = 20;

/**
 * Every distinct project `new` can produce: each subset of the supported
 * layers, resolved (requirements filled, conflicts dropped), as layer names
 * in applying order.
 */
export function combinationsOf(registry: Registry): string[][] {
  const supported = [...registry.values()]
    .filter((layer) => layer.tier === "supported")
    .map((layer) => layer.name);
  const seen = new Map<string, string[]>();
  for (let mask = 0; mask < 2 ** supported.length; mask++) {
    const requested = supported.filter(
      (_, index) => (mask & (1 << index)) !== 0,
    );
    let layers: readonly Layer[];
    try {
      layers = plan(registry, { requested, recipes: false }).layers;
    } catch {
      continue;
    }
    const names = layers.map((layer) => layer.name);
    seen.set([...names].sort().join(","), names);
  }
  return [...seen.values()].sort(
    (a, b) => a.length - b.length || a.join().localeCompare(b.join()),
  );
}

/** Layers in some combinations but not all: the ones a variant turns on or off. */
export function optionalLayers(combinations: readonly string[][]): string[] {
  const all = [...new Set(combinations.flat())].sort();
  return all.filter(
    (name) => !combinations.every((combination) => combination.includes(name)),
  );
}

/** Each on/off state of a pair of layers that `combination` shows. */
function pairStates(
  combination: readonly string[],
  optional: readonly string[],
): string[] {
  const states: string[] = [];
  for (const [index, a] of optional.entries())
    for (const b of optional.slice(index + 1))
      states.push(
        `${a}=${combination.includes(a)},${b}=${combination.includes(b)}`,
      );
  return states;
}

/**
 * The combinations to check: all of them up to `allUpTo`, else a greedy pairwise cover: every on/off state of every pair of
 * optional layers that some combination shows appears in a chosen one.
 */
export function variantsOf(registry: Registry): {
  coverage: "all" | "pairwise";
  variants: string[][];
} {
  const combinations = combinationsOf(registry);
  if (combinations.length <= allUpTo)
    return { coverage: "all", variants: combinations };
  const optional = optionalLayers(combinations);
  const uncovered = new Set(
    combinations.flatMap((combination) => pairStates(combination, optional)),
  );
  const variants: string[][] = [];
  while (uncovered.size > 0) {
    let best: string[] = [];
    let bestGain = 0;
    for (const combination of combinations) {
      const gain = pairStates(combination, optional).filter((state) =>
        uncovered.has(state),
      ).length;
      if (gain > bestGain) [best, bestGain] = [combination, gain];
    }
    for (const state of pairStates(best, optional)) uncovered.delete(state);
    variants.push(best);
  }
  return { coverage: "pairwise", variants };
}
