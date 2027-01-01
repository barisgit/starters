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

test("bun-app serves a typed React Query client without native or browser tooling", async () => {
  const { project, read } = await build(["bun-app"]);
  const server = await read("apps/server/package.json");
  for (const dependency of [
    "@orpc/server",
    "@orpc/tanstack-query",
    "@tanstack/react-query",
  ])
    expect(server).toContain(`"${dependency}"`);
  expect(server).not.toContain("@demo-app/native");
  for (const file of [
    "Cargo.toml",
    "packages/native/package.json",
    "apps/e2e/package.json",
  ])
    expect(project.written.has(file)).toBe(false);
  const workflow = Bun.YAML.parse(await read(".github/workflows/ci.yml"));
  expect(runsOf(workflow, "check")).not.toContain("rustup toolchain install");
  expect(runsOf(workflow, "e2e")).toEqual([]);
});

test.each([
  "bun-app,playwright",
  "local-server,cli,playwright",
  "sql",
  "convex",
])(
  "%s includes the shared browser harness and runs it in CI",
  async (layers) => {
    const { read } = await build(layers.split(","));
    const manifest = await read("apps/e2e/package.json");
    expect(manifest).toContain('"@playwright/test"');
    expect(manifest).toContain('"@axe-core/playwright"');
    const workflow = Bun.YAML.parse(await read(".github/workflows/ci.yml"));
    expect(runsOf(workflow, "e2e")).toContain("bun run test:e2e");
  },
);
