// `bun run check:templates [layer...]`: generates every combination of
// supported layers `bun run new` can produce (src/variants.ts) and runs its
// root's `check` commands (layer.json): a locked install and the project's
// full gate, `bun run check` or `moon run :check`; then adds each recipe to its
// minimal base, and every recipe in turn to the base they share, and checks
// the result. On a fresh base `add` must report nothing left to do. With
// layer names, only the combinations containing all named supported layers
// and the named recipes. A failing project's directory is kept for
// inspection. The results go to .scratch/check-templates.json.

import { mkdir, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { type Gap, projectToken } from "../src/apply";
import {
  addLayer,
  defaultLayersRoot,
  lockfile,
  lockLayerOf,
} from "../src/commands";
import { type Layer, loadRegistry, plan, rootCapability } from "../src/layers";
import { variantsOf } from "../src/variants";
import { generateScratch, probeName, repoRoot, step } from "./scratch";

type Result = {
  /** The layers asked for: a combination, or a recipe on its base. */
  layers: string[];
  kind: "combination" | "recipe" | "recipes";
  passed: boolean;
  seconds: number;
  /** Where a failed project was kept. */
  kept?: string;
};

const registry = await loadRegistry(defaultLayersRoot);
const requested = Bun.argv.slice(2);
for (const name of requested)
  if (!registry.has(name)) {
    console.error(`Unknown layer "${name}".`);
    process.exit(2);
  } else if (registry.get(name)?.tier === "part") {
    console.error(`${name} is a part; check a layer that requires it.`);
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
 * Whether the project's pruned lockfile resolved every package from the
 * layers' lockfile; false (with the strays printed) when Bun resolved
 * something new, meaning the layers need `bun run lock`. True for a project
 * without Bun.
 */
async function resolvedFromLayersLock(
  layers: readonly Layer[],
  project: string,
): Promise<boolean> {
  const holder = await lockLayerOf(layers);
  if (holder === undefined) return true;
  const rootLock = Bun.file(join(holder.dir, lockfile));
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
    await Bun.file(join(project, lockfile)).text(),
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

/** Runs `commands` in order until one fails; true when all pass. */
async function steps(
  commands: readonly (readonly string[])[],
  cwd: string,
): Promise<boolean> {
  for (const command of commands)
    if (!(await step([...command], cwd))) return false;
  return true;
}

/** The root's install-and-gate commands for a project of `layers`. */
function checkOf(layers: readonly string[]): readonly (readonly string[])[] {
  const root = plan(registry, {
    requested: layers,
    recipes: true,
  }).layers.find((layer) => layer.provides.includes(rootCapability));
  if (root === undefined || root.check.length === 0)
    throw new Error(`No root with \`check\` commands for ${layers.join(",")}.`);
  return root.check;
}

async function checkCombination(layers: string[]): Promise<Result> {
  console.log(`\n=== new --layers ${layers.join(",")}`);
  const started = performance.now();
  const project = await generateScratch(layers);
  const resolved = plan(registry, { requested: layers, recipes: false });
  const passed =
    project !== null &&
    (await resolvedFromLayersLock(resolved.layers, project)) &&
    (await steps(checkOf(layers), project));
  return finish({ layers, kind: "combination", passed }, started, project);
}

/** Adds `recipes` in turn to a new project of `base` and checks it. */
async function checkRecipes(
  base: string[],
  recipes: string[],
  kind: "recipe" | "recipes",
): Promise<Result> {
  console.log(
    `\n=== new --layers ${base.join(",")}, then add ${recipes.join(", ")}`,
  );
  const started = performance.now();
  const project = await generateScratch(base);
  let passed = project !== null;
  if (project !== null) {
    const gaps: Gap[] = [];
    for (const recipe of recipes)
      gaps.push(...(await addLayer({ root: project, layer: recipe })).gaps);
    for (const gap of gaps)
      console.log(`add reported ${gap.problem}: ${gap.layer} ${gap.path}`);
    // Recipes are not in the lockfile: install what they added first.
    passed =
      gaps.length === 0 &&
      (await step(["bun", "install"], project)) &&
      (await steps(checkOf(base), project));
  }
  return finish(
    { layers: [...base, ...recipes], kind, passed },
    started,
    project,
  );
}

/** The supported layers `recipes` need, directly or through their requirements. */
function baseOf(recipes: readonly string[]): string[] {
  return plan(registry, { requested: recipes, recipes: true })
    .layers.filter((layer) => layer.tier === "supported")
    .map((layer) => layer.name);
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
const allRecipes = [...registry.values()]
  .filter((layer) => layer.tier === "recipe")
  .map((layer) => layer.name);
for (const recipe of allRecipes)
  if (checkAll || recipesNamed.includes(recipe))
    results.push(await checkRecipes(baseOf([recipe]), [recipe], "recipe"));
if (checkAll && allRecipes.length > 1)
  results.push(await checkRecipes(baseOf(allRecipes), allRecipes, "recipes"));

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
