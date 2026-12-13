// `bun run lock`: refreshes the root layer's bun.lock after a layer's package
// manifests change. It generates the union of every supported layer (keeping
// layers that conflict, which no real project combines), runs an unlocked
// install there (keeping the lockfile's existing resolutions, so a relock
// moves no other package; delete the lockfile first to refresh every
// transitive version) and copies the lockfile back with the project name
// replaced by the placeholder. `bun run new` prunes it to the layers a
// project uses, and `bun run check:templates` fails if a combination needed
// a package the lockfile lacks. Recipes are not in it: `bun run add` leaves
// the install to the project.

import { rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { projectToken, substitute } from "../src/apply";
import { createProject, defaultLayersRoot } from "../src/commands";
import { loadRegistry, rootCapability } from "../src/layers";
import { probeName, scratchProject, step } from "./scratch";

const registry = await loadRegistry(defaultLayersRoot);
const supported = [...registry.values()].filter(
  (layer) => layer.tier === "supported",
);
const root = supported.find((layer) => layer.provides.includes(rootCapability));
if (root === undefined) throw new Error("No supported root layer.");
const destination = join(root.dir, "bun.lock");
const project = await scratchProject();
await createProject({
  target: project,
  name: probeName,
  layers: supported.map((layer) => layer.name),
  union: true,
});
const existing = Bun.file(destination);
if (await existing.exists())
  await Bun.write(
    join(project, "bun.lock"),
    substitute(await existing.text(), probeName),
  );
if (!(await step(["bun", "install"], project))) process.exit(1);
const lock = await Bun.file(join(project, "bun.lock")).text();
await Bun.write(destination, lock.replaceAll(probeName, projectToken));
await rm(dirname(project), { recursive: true, force: true });
console.log(`Wrote ${destination}.`);
