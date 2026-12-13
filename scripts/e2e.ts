// `bun run e2e <layer>`: generates a project with the layer and runs the
// `run` steps of its own CI's e2e job (`.github/workflows/ci.yml`) in order,
// so the generated project's browser journeys are proven the way its CI
// would run them. Needs what that job needs (Docker for sql). The project is
// a git repository with one commit, because the job fails on a diff in
// committed generated files. A failing project's directory is kept; a
// passing one is deleted, with its Postgres container and data (`postgres:down`)
// when the project has one.

import { rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { generateScratch, step } from "./scratch";

/** The fields of a GitHub Actions workflow read here. */
type Step = { run?: string; "working-directory"?: string };
type Workflow = { jobs: { e2e?: { steps: Step[] } } };

/** The step keys this script follows; any other would be ignored silently. */
const followed = new Set(["name", "uses", "with", "run", "working-directory"]);

function isWorkflow(value: unknown): value is Workflow {
  return typeof value === "object" && value !== null && "jobs" in value;
}

const layer = Bun.argv[2];
if (layer === undefined || Bun.argv.length > 3) {
  console.error("Usage: bun run e2e <layer>");
  process.exit(2);
}

const project = await generateScratch([layer]);
if (project === null) process.exit(1);
const workflow = Bun.YAML.parse(
  await Bun.file(join(project, ".github/workflows/ci.yml")).text(),
);
const job = isWorkflow(workflow) ? workflow.jobs.e2e : undefined;
if (job === undefined) {
  console.error(`The ${layer} project's CI has no e2e job.`);
  process.exit(2);
}

const git = (...args: string[]) =>
  step(
    [
      "git",
      "-c",
      "user.name=starters",
      "-c",
      "user.email=starters@example.com",
      "-c",
      "core.hooksPath=/dev/null",
      ...args,
    ],
    project,
  );
let passed = (await git("init", "-q")) && (await git("add", "-A"));
passed &&= await git("commit", "-q", "-m", "Generated");
for (const entry of job.steps) {
  const unknown = Object.keys(entry).filter((key) => !followed.has(key));
  if (unknown.length > 0) {
    console.error(
      `The e2e job uses step keys this script ignores: ${unknown.join(", ")}.`,
    );
    passed = false;
  }
  if (!passed) break;
  const { run, "working-directory": cwd } = entry;
  if (run !== undefined)
    passed = await step(
      ["bash", "-eo", "pipefail", "-c", run],
      join(project, cwd ?? "."),
    );
}

console.log(
  `=== e2e ${layer}: ${passed ? "passed" : `failed, kept in ${project}`}`,
);
if (!passed) process.exit(1);
const manifest = await Bun.file(join(project, "package.json")).json();
if (manifest.scripts?.["postgres:down"] !== undefined)
  await step(["bun", "run", "postgres:down", "--volumes"], project);
await rm(dirname(project), { recursive: true, force: true });
