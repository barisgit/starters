// Generates the variants of every template (or of the templates named as
// arguments) into a scratch directory and runs that project's locked install
// and `bun run check`. Variants are every flag combination, or a pairwise
// cover from `pairwiseFrom` flags on (src/templates.ts). A failing variant's
// directory is kept for inspection. The results go to
// .scratch/check-templates.json.

import { mkdir, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { projectToken } from "../src/generate";
import {
  coverageOf,
  isTemplateId,
  type TemplateId,
  templates,
  variantsOf,
} from "../src/templates";
import { generateScratch, probeName, repoRoot, step } from "./variants";

type Result = {
  template: string;
  coverage: "all" | "pairwise";
  flags: string[];
  passed: boolean;
  seconds: number;
  /** Where a failed variant was kept. */
  kept?: string;
};

const requested = Bun.argv.slice(2);
for (const id of requested)
  if (!isTemplateId(id)) {
    console.error(`Unknown template "${id}".`);
    process.exit(2);
  }
const ids = requested.length > 0 ? requested : Object.keys(templates);

/** Package entries of a bun.lock: one line each, `"<key>": [...]`. */
function packageLines(lock: string): string[] {
  return lock.split("\n").filter((line) => /^ {4}"[^"]+": \[/.test(line));
}

/**
 * What an entry resolved: its value (`["name@version", ..., integrity]`)
 * without its key. The key is the hoisting path, which moves when pruning
 * drops a flag's packages (a nested `a/b` can become the top-level `b`)
 * without resolving anything new.
 */
function resolution(line: string): string {
  return line.slice(line.indexOf('": [') + 3);
}

/**
 * Whether the project's pruned lockfile resolved every package from the
 * template's lockfile; false (with the strays printed) when Bun resolved
 * something new, meaning the template needs `bun run lock`.
 */
async function resolvedFromTemplateLock(
  id: TemplateId,
  project: string,
): Promise<boolean> {
  const ownLayer = templates[id].layers.at(-1) ?? "";
  const templateLock = Bun.file(
    join(repoRoot, "templates", ownLayer, "bun.lock"),
  );
  if (!(await templateLock.exists())) return true;
  const known = new Set(
    packageLines(
      (await templateLock.text()).replaceAll(projectToken, probeName),
    ).map(resolution),
  );
  if (known.size === 0) {
    // A changed lockfile layout must fail the check, not pass it unchecked.
    console.error(
      `No package entries found in templates/${ownLayer}/bun.lock.`,
    );
    return false;
  }
  const strays = packageLines(
    await Bun.file(join(project, "bun.lock")).text(),
  ).filter((line) => !known.has(resolution(line)));
  if (strays.length > 0)
    console.error(
      `Resolved outside templates/${ownLayer}/bun.lock; run \`bun run lock ${id}\`:\n${strays.join("\n")}`,
    );
  return strays.length === 0;
}

async function checkVariant(id: TemplateId, flags: string[]): Promise<Result> {
  const label = [id, ...flags.map((flag) => `--${flag}`)].join(" ");
  console.log(`\n=== ${label}`);
  const started = performance.now();
  const project = await generateScratch(id, flags);
  const passed =
    project !== null &&
    (await resolvedFromTemplateLock(id, project)) &&
    (await step(["bun", "install", "--frozen-lockfile"], project)) &&
    (await step(["bun", "run", "check"], project));
  const result: Result = {
    template: id,
    coverage: coverageOf(templates[id]),
    flags,
    passed,
    seconds: Math.round((performance.now() - started) / 1000),
  };
  if (passed && project !== null)
    await rm(dirname(project), { recursive: true, force: true });
  else result.kept = project ?? "no directory";
  console.log(`=== ${label}: ${passed ? "passed" : "failed"}`);
  return result;
}

const results: Result[] = [];
for (const id of ids) {
  if (!isTemplateId(id)) continue;
  for (const flags of variantsOf(templates[id]))
    results.push(await checkVariant(id, flags));
}

const summary = join(repoRoot, ".scratch/check-templates.json");
await mkdir(dirname(summary), { recursive: true });
await Bun.write(summary, `${JSON.stringify(results, null, 2)}\n`);
const failures = results.filter((result) => !result.passed);
console.log(
  `\n${results.length - failures.length}/${results.length} variants passed; results in ${summary}.`,
);
if (failures.length > 0) {
  console.error(
    `Template variants failed:\n${failures
      .map(
        (failure) =>
          `${[failure.template, ...failure.flags.map((flag) => `--${flag}`)].join(" ")} (kept in ${failure.kept})`,
      )
      .join("\n")}`,
  );
  process.exit(1);
}
