import { afterAll, expect, test } from "bun:test";
import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { generate } from "../src/generate";

const roots: string[] = [];
afterAll(async () => {
  for (const root of roots) await rm(root, { recursive: true, force: true });
});

/**
 * The CI workflow `layers` emit, after a probe change to the baseline's check
 * step, so the test can see baseline changes reach every stack.
 */
async function workflowOf(layers: string[]): Promise<unknown> {
  const root = await mkdtemp(join(tmpdir(), "starters-ci-"));
  roots.push(root);
  const layersRoot = join(root, "layers");
  await cp(join(import.meta.dir, "../templates"), layersRoot, {
    recursive: true,
  });
  const workflow = join(layersRoot, "baseline/.github/workflows/ci.yml");
  await Bun.write(
    workflow,
    (await Bun.file(workflow).text()).replace(
      "- run: bun run check",
      "- run: bun run baseline-probe",
    ),
  );
  const target = join(root, "project");
  await generate({ layersRoot, layers, name: "demo", target });
  const emitted = await Bun.file(
    join(target, ".github/workflows/ci.yml"),
  ).text();
  return Bun.YAML.parse(emitted);
}

/** The `run` commands of `job`, in order. */
function runsOf(workflow: unknown, job: string): string[] {
  const jobs =
    typeof workflow === "object" && workflow !== null && "jobs" in workflow
      ? workflow.jobs
      : null;
  const entry =
    typeof jobs === "object" && jobs !== null
      ? Object.entries(jobs).find(([name]) => name === job)?.[1]
      : null;
  const steps: unknown =
    typeof entry === "object" && entry !== null && "steps" in entry
      ? entry.steps
      : [];
  return (Array.isArray(steps) ? steps : []).flatMap((step: unknown) =>
    typeof step === "object" && step !== null && "run" in step
      ? [String(step.run)]
      : [],
  );
}

test("baseline CI changes propagate alongside stack jobs", async () => {
  const workflow = await workflowOf(["baseline", "convex-web"]);
  expect(workflow).toMatchObject({
    jobs: {
      check: {
        steps: expect.arrayContaining([{ run: "bun run baseline-probe" }]),
      },
      e2e: { steps: expect.arrayContaining([{ run: "bun run test:e2e" }]) },
    },
  });
  expect(runsOf(workflow, "check")).not.toContain("rustup toolchain install");
});

test("a stack's check setup runs before the install, inside the baseline check job", async () => {
  const workflow = await workflowOf(["baseline", "station"]);
  const check = runsOf(workflow, "check");
  expect(check).toEqual([
    "rustup toolchain install",
    "bun install --frozen-lockfile",
    "bun run baseline-probe",
  ]);
  expect(runsOf(workflow, "native-drift")).toContain("bun run native");
});
