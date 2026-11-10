import { expect, test } from "bun:test";
import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { generate } from "../src/generate";

test("baseline CI changes propagate alongside stack jobs", async () => {
  const root = await mkdtemp(join(tmpdir(), "starters-ci-"));
  try {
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
    await generate({
      layersRoot,
      layers: ["baseline", "convex-web"],
      name: "demo",
      target,
    });
    const emitted = await Bun.file(
      join(target, ".github/workflows/ci.yml"),
    ).text();
    expect(Bun.YAML.parse(emitted)).toMatchObject({
      jobs: {
        check: {
          steps: expect.arrayContaining([{ run: "bun run baseline-probe" }]),
        },
        e2e: { steps: expect.arrayContaining([{ run: "bun run test:e2e" }]) },
      },
    });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
