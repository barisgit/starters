// `bun run lock <template>`: refreshes the template's bun.lock after its
// package manifests change. It generates the template without flags, runs an
// unlocked install there and copies the lockfile back with the project name
// replaced by the placeholder. Flag layers must not change dependencies, so
// one lockfile serves every variant; `bun run check:templates` installs each
// variant with --frozen-lockfile and fails if one does.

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
const project = await generateScratch(id, []);
if (ownLayer === undefined || project === null) process.exit(1);
await rm(join(project, "bun.lock"), { force: true });
if (!(await step(["bun", "install"], project))) process.exit(1);

const lock = await Bun.file(join(project, "bun.lock")).text();
const destination = join(repoRoot, "templates", ownLayer, "bun.lock");
await Bun.write(destination, lock.replaceAll(probeName, projectToken));
await rm(dirname(project), { recursive: true, force: true });
console.log(`Wrote ${destination}.`);
