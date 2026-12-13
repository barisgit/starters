import { expect, test } from "bun:test";
import { build } from "./helpers";

/** The CI workflow a project with `layers` gets, parsed. */
async function workflowOf(layers: string[]): Promise<unknown> {
  const { read } = await build(layers);
  return Bun.YAML.parse(await read(".github/workflows/ci.yml"));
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

test("a layer's CI job joins the baseline's check job", async () => {
  const workflow = await workflowOf(["convex"]);
  expect(runsOf(workflow, "check")).toEqual([
    "bun install --frozen-lockfile",
    "bun run check",
  ]);
  expect(runsOf(workflow, "e2e")).toContain("bun run test:e2e");
});

test("a layer's check setup runs before the install, inside the baseline check job", async () => {
  const workflow = await workflowOf(["cli"]);
  expect(runsOf(workflow, "check")).toEqual([
    "rustup toolchain install",
    "bun install --frozen-lockfile",
    "bun run check",
  ]);
  expect(runsOf(workflow, "native-drift")).toContain("bun run native");
});

test("a moon project's check job sets up proto and Rust, then runs the moon gate", async () => {
  const workflow = await workflowOf(["rust-cli"]);
  expect(runsOf(workflow, "check")).toEqual([
    "rustup toolchain install",
    "moon run :check",
  ]);
});
