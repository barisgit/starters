// Generates every variant of every template (or of the templates named as
// arguments) into a scratch directory and runs that project's locked install
// and `bun run check`. A failing variant's directory is kept for inspection.

import { rm } from "node:fs/promises";
import { dirname } from "node:path";
import { isTemplateId, templates, variantsOf } from "../src/templates";
import { generateScratch, step } from "./variants";

const requested = Bun.argv.slice(2);
for (const id of requested)
  if (!isTemplateId(id)) {
    console.error(`Unknown template "${id}".`);
    process.exit(2);
  }
const ids = requested.length > 0 ? requested : Object.keys(templates);

const failures: string[] = [];
for (const id of ids) {
  if (!isTemplateId(id)) continue;
  for (const flags of variantsOf(templates[id])) {
    const label = [id, ...flags.map((flag) => `--${flag}`)].join(" ");
    console.log(`\n=== ${label}`);
    const project = await generateScratch(id, flags);
    const passed =
      project !== null &&
      (await step(["bun", "install", "--frozen-lockfile"], project)) &&
      (await step(["bun", "run", "check"], project));
    if (passed && project !== null) {
      await rm(dirname(project), { recursive: true, force: true });
      console.log(`=== ${label}: passed`);
    } else {
      failures.push(`${label} (kept in ${project ?? "no directory"})`);
      console.log(`=== ${label}: failed`);
    }
  }
}

if (failures.length > 0) {
  console.error(`\nTemplate variants failed:\n${failures.join("\n")}`);
  process.exit(1);
}
