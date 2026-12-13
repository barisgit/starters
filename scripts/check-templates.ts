// `bun run check:templates [layer...]`: generates every combination of
// supported layers `bun run new` can produce (src/variants.ts) and runs that
// project's locked install and `bun run check`; then adds each recipe to its
// minimal base and checks the result. With layer names, only the
// combinations containing all named supported layers and the named recipes.
// A failing project's directory is kept for inspection. The results go to
// .scratch/check-templates.json.
//
// A recipe's files that the base already has are reported by `add` and left
// for the agent to merge by hand. On a fresh base the layer's version is that
// merge, so the check copies it over before checking.

import { mkdir, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { projectToken, substitute } from "../src/apply";
import { addLayer, defaultLayersRoot } from "../src/commands";
import { type Layer, loadRegistry, plan, rootCapability } from "../src/layers";
import { variantsOf } from "../src/variants";
import { generateScratch, probeName, repoRoot, step } from "./scratch";

type Result = {
  /** The layers asked for: a combination, or a recipe on its base. */
  layers: string[];
  kind: "combination" | "recipe";
  passed: boolean;
  seconds: number;
  /** Where a failed project was kept. */
  kept?: string;
};

const registry = await loadRegistry(defaultLayersRoot);
const biome = join(repoRoot, "node_modules/.bin/biome");
const requested = Bun.argv.slice(2);
for (const name of requested)
  if (!registry.has(name)) {
    console.error(`Unknown layer "${name}".`);
    process.exit(2);
  }
const named = (tier: Layer["tier"]) =>
  requested.filter((name) => registry.get(name)?.tier === tier);

/** Package entries of a bun.lock: one line each, `"<key>": [...]`. */
function packageLines(lock: string): string[] {
  return lock.split("\n").filter((line) => /^ {4}"[^"]+": \[/.test(line));
}

/**
 * What an entry resolved: its value (`["name@version", ..., integrity]`)
 * without its key. The key is the hoisting path, which moves when pruning
 * drops packages (a nested `a/b` can become the top-level `b`) without
 * resolving anything new.
 */
function resolution(line: string): string {
  return line.slice(line.indexOf('": [') + 3);
}

/**
 * Whether the project's pruned lockfile resolved every package from the root
 * layer's lockfile; false (with the strays printed) when Bun resolved
 * something new, meaning the layers need `bun run lock`.
 */
async function resolvedFromRootLock(
  root: Layer,
  project: string,
): Promise<boolean> {
  const rootLock = Bun.file(join(root.dir, "bun.lock"));
  if (!(await rootLock.exists())) return true;
  const known = new Set(
    packageLines(
      (await rootLock.text()).replaceAll(projectToken, probeName),
    ).map(resolution),
  );
  if (known.size === 0) {
    // A changed lockfile layout must fail the check, not pass it unchecked.
    console.error(`No package entries found in ${rootLock.name}.`);
    return false;
  }
  const strays = packageLines(
    await Bun.file(join(project, "bun.lock")).text(),
  ).filter((line) => !known.has(resolution(line)));
  if (strays.length > 0)
    console.error(
      `Resolved outside ${rootLock.name}; run \`bun run lock\`:\n${strays.join("\n")}`,
    );
  return strays.length === 0;
}

async function finish(
  result: Omit<Result, "seconds" | "kept">,
  started: number,
  project: string | null,
): Promise<Result> {
  const label = result.layers.join(",");
  console.log(`=== ${label}: ${result.passed ? "passed" : "failed"}`);
  const done: Result = {
    ...result,
    seconds: Math.round((performance.now() - started) / 1000),
  };
  if (result.passed && project !== null)
    await rm(dirname(project), { recursive: true, force: true });
  else done.kept = project ?? "no directory";
  return done;
}

async function checkCombination(layers: string[]): Promise<Result> {
  console.log(`\n=== new --layers ${layers.join(",")}`);
  const started = performance.now();
  const project = await generateScratch(layers);
  const root = plan(registry, {
    requested: layers,
    recipes: false,
  }).layers.find((layer) => layer.provides.includes(rootCapability));
  const passed =
    project !== null &&
    root !== undefined &&
    (await resolvedFromRootLock(root, project)) &&
    (await step(["bun", "install", "--frozen-lockfile"], project)) &&
    (await step(["bun", "run", "check"], project));
  return finish({ layers, kind: "combination", passed }, started, project);
}

async function checkRecipe(recipe: Layer): Promise<Result> {
  const base = plan(registry, { requested: [recipe.name], recipes: true })
    .layers.filter((layer) => layer !== recipe)
    .map((layer) => layer.name);
  console.log(`\n=== new --layers ${base.join(",")}, then add ${recipe.name}`);
  const started = performance.now();
  const project = await generateScratch(base);
  let passed = false;
  if (project !== null) {
    const added = await addLayer({ root: project, layer: recipe.name });
    const merged: string[] = [];
    for (const gap of added.gaps) {
      console.log(`add reported ${gap.problem}: ${gap.path}`);
      if (gap.problem === "exists" && gap.source !== undefined) {
        await Bun.write(
          join(project, gap.path),
          substitute(await Bun.file(gap.source).text(), probeName),
        );
        merged.push(gap.path);
      }
    }
    passed =
      added.gaps.every((gap) => gap.problem === "exists") &&
      // The name changes import order, as `new` and `add` format for.
      (merged.length === 0 ||
        (await step(
          [biome, "check", "--write", "--linter-enabled=false", ...merged],
          project,
        ))) &&
      (await step(["bun", "install"], project)) &&
      (await step(["bun", "run", "check"], project));
  }
  return finish(
    { layers: [...base, recipe.name], kind: "recipe", passed },
    started,
    project,
  );
}

const results: Result[] = [];
const { coverage, variants } = variantsOf(registry);
const supportedNamed = named("supported");
const recipesNamed = named("recipe");
const checkAll = requested.length === 0;
for (const layers of variants)
  if (
    checkAll ||
    (supportedNamed.length > 0 &&
      supportedNamed.every((name) => layers.includes(name)))
  )
    results.push(await checkCombination(layers));
for (const layer of registry.values())
  if (
    layer.tier === "recipe" &&
    (checkAll || recipesNamed.includes(layer.name))
  )
    results.push(await checkRecipe(layer));

const summary = join(repoRoot, ".scratch/check-templates.json");
await mkdir(dirname(summary), { recursive: true });
await Bun.write(summary, `${JSON.stringify({ coverage, results }, null, 2)}\n`);
console.log(`\nCombinations: ${coverage}.`);
for (const result of results)
  console.log(
    `${result.passed ? "passed" : "FAILED"}  ${result.kind.padEnd(11)} ${result.layers.join(",")}  ${result.seconds}s${result.kept === undefined ? "" : `  kept in ${result.kept}`}`,
  );
const failures = results.filter((result) => !result.passed);
console.log(
  `${results.length - failures.length}/${results.length} passed; results in ${summary}.`,
);
if (failures.length > 0) process.exit(1);
