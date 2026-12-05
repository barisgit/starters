// `bun run lock <template>`: refreshes the template's bun.lock after its
// package manifests change, its own or a flag layer's. It generates the
// template with every flag on, runs an unlocked install there (keeping the
// lockfile's existing resolutions, so a relock moves no other package; delete
// the template's bun.lock first to refresh every transitive version) and
// copies the lockfile back with the project name replaced by the placeholder. That one
// lockfile covers the union of all flags; `bun run new` prunes it to the
// flags a project turns on (see src/cli.ts), and `bun run check:templates`
// fails if a variant needed a package the lockfile lacks.

import { rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { projectToken } from "../src/generate";
import { isTemplateId, templates } from "../src/templates";
import { generateScratch, probeName, repoRoot, step } from "./variants";

const id = Bun.argv[2];
if (id === undefined || !isTemplateId(id)) {
  console.error(
    `Usage: bun run lock <template>\nTemplates: ${Object.keys(templates).join(", ")}`,
  );
  process.exit(2);
}
const ownLayer = templates[id].layers.at(-1);
const project = await generateScratch(id, Object.keys(templates[id].flags));
if (ownLayer === undefined || project === null) process.exit(1);
if (!(await step(["bun", "install"], project))) process.exit(1);

const lock = await Bun.file(join(project, "bun.lock")).text();
const destination = join(repoRoot, "templates", ownLayer, "bun.lock");
await Bun.write(destination, lock.replaceAll(probeName, projectToken));
await rm(dirname(project), { recursive: true, force: true });
console.log(`Wrote ${destination}.`);
