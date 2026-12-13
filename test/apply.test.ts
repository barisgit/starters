import { describe, expect, test } from "bun:test";
import { chmod, stat } from "node:fs/promises";
import { join } from "node:path";
import {
  applyLayer,
  type Difference,
  deepMerge,
  readRecord,
} from "../src/apply";
import { loadRegistry } from "../src/layers";
import { build, layersAt, newProject, tempDir, writeTree } from "./helpers";

const guide = (title: string) => ({
  "GUIDE.md": `# ${title}\n\nRules.\n`,
  "APPLY.md": "Steps.\n",
});

/** A root layer with the anchors every layer's AGENTS line and README need. */
const base = {
  ...guide("base: the root"),
  "layer.json": JSON.stringify({
    name: "base",
    tier: "supported",
    provides: ["root"],
    requires: [],
    anchors: ["layers", "readme"],
  }),
  "files/AGENTS.md": "# Agents\n\n<!-- starters:layers -->\n\nKeep anchors.\n",
  "files/README.md": "# __PROJECT__\n\n<!-- starters:readme -->\n",
  "files/package.json":
    '{ "name": "__PROJECT__", "scripts": { "check": "a" } }\n',
  "files/bin/hook.sh": "#!/bin/sh\n",
};

const feature = {
  ...guide("feature: a feature"),
  "layer.json": JSON.stringify({
    name: "feature",
    tier: "supported",
    provides: ["feature"],
    requires: ["root"],
    inserts: [{ file: "README.md", at: "readme", text: ["## Feature", ""] }],
  }),
  "files/package.merge.json":
    '{ "scripts": { "check": "b", "f": "f" }, "dependencies": { "@__PROJECT__/f": "workspace:*" } }\n',
  "files/packages/__PROJECT__-f/env.ts":
    "export const prefix = '__PROJECT_ENV__';\n",
};

const recipe = {
  ...guide("recipe: an add-on"),
  "layer.json": JSON.stringify({
    name: "recipe",
    tier: "recipe",
    provides: ["recipe"],
    requires: ["feature"],
    inserts: [
      { file: "README.md", at: "readme", text: "## Recipe\n" },
      { file: "README.md", at: "gone", text: "x" },
    ],
  }),
  "files/README.md": "replaced?\n",
  "files/new.txt": "new\n",
};

async function sampleRoot() {
  const root = await layersAt({ base, feature, recipe });
  await chmod(join(root, "base/files/bin/hook.sh"), 0o755);
  return root;
}

describe("new", () => {
  test("copies, merges, substitutes, inserts and records the layers", async () => {
    const { read, project } = await build(["feature"], {
      layersRoot: await sampleRoot(),
    });
    expect(await read("README.md")).toBe(
      "# demo-app\n\n## Feature\n\n<!-- starters:readme -->\n",
    );
    expect(await read("AGENTS.md")).toBe(
      "# Agents\n\n- [base](docs/layers/base.md): base: the root\n- [feature](docs/layers/feature.md): feature: a feature\n<!-- starters:layers -->\n\nKeep anchors.\n",
    );
    expect(await read("docs/layers/feature.md")).toBe(
      "# feature: a feature\n\nRules.\n",
    );
    expect(await read("packages/demo-app-f/env.ts")).toBe(
      "export const prefix = 'DEMO_APP';\n",
    );
    expect(JSON.parse(await read("package.json"))).toEqual({
      name: "demo-app",
      scripts: { check: "b", f: "f" },
      dependencies: { "@demo-app/f": "workspace:*" },
    });
    expect(await readRecord(project.root)).toEqual({
      name: "demo-app",
      layers: ["base", "feature"],
    });
    expect(
      (await stat(join(project.root, "bin/hook.sh"))).mode & 0o111,
    ).not.toBe(0);
    expect([...project.written].sort()).toEqual([
      ".starters.json",
      "AGENTS.md",
      "README.md",
      "bin/hook.sh",
      "docs/layers/base.md",
      "docs/layers/feature.md",
      "package.json",
      "packages/demo-app-f/env.ts",
    ]);
  });

  test("two layers writing one file is a defect, unless the later one replaces it", async () => {
    const clashing = { ...feature, "files/README.md": "# __PROJECT__ too\n" };
    const root = await layersAt({ base, feature: clashing });
    await expect(build(["feature"], { layersRoot: root })).rejects.toThrow(
      "Layer feature: exists at README.md",
    );
    const layerJson = JSON.parse(feature["layer.json"]);
    const replacing = await layersAt({
      base,
      feature: {
        ...clashing,
        "layer.json": JSON.stringify({
          ...layerJson,
          inserts: [],
          replaces: ["README.md"],
        }),
      },
    });
    const { read } = await build(["feature"], { layersRoot: replacing });
    expect(await read("README.md")).toBe("# demo-app too\n");
  });
});

describe("add", () => {
  test("keeps the project's files, reports what it could not do, and is idempotent", async () => {
    const layersRoot = await sampleRoot();
    const { project } = await build(["feature"], { layersRoot });
    const registry = await loadRegistry(layersRoot);
    const recipeLayer = registry.get("recipe");
    if (recipeLayer === undefined) throw new Error("no recipe layer");
    const adding = newProject(project.root, "report");
    await applyLayer(adding, recipeLayer);
    const readme = await Bun.file(join(project.root, "README.md")).text();
    expect(readme).toBe(
      "# demo-app\n\n## Feature\n\n## Recipe\n<!-- starters:readme -->\n",
    );
    expect(await Bun.file(join(project.root, "new.txt")).text()).toBe("new\n");
    expect(adding.gaps).toEqual([
      expect.objectContaining({ path: "README.md", problem: "exists" }),
      expect.objectContaining({
        path: "README.md",
        problem: "no-anchor",
        anchor: "gone",
      }),
    ]);

    const again = newProject(project.root, "report");
    await applyLayer(again, recipeLayer);
    expect(await Bun.file(join(project.root, "README.md")).text()).toBe(readme);
    expect(again.gaps.map((gap) => gap.problem)).toEqual([
      "exists",
      "no-anchor",
    ]);
  });

  test("re-adding a layer keeps the project's JSON values and reports the layer's", async () => {
    const layersRoot = await sampleRoot();
    const { project } = await build(["feature"], { layersRoot });
    const path = join(project.root, "package.json");
    const before = JSON.parse(await Bun.file(path).text());
    const ours = { ...before, scripts: { ...before.scripts, check: "ours" } };
    await Bun.write(path, JSON.stringify(ours));
    const registry = await loadRegistry(layersRoot);
    const again = registry.get("feature");
    if (again === undefined) throw new Error("no feature layer");
    const adding = newProject(project.root, "report");
    await applyLayer(adding, again);
    expect(JSON.parse(await Bun.file(path).text()).scripts.check).toBe("ours");
    expect(adding.gaps).toContainEqual(
      expect.objectContaining({
        path: "package.json",
        problem: "differs",
        key: "scripts.check",
      }),
    );
  });

  test("a project without a usable record is refused", async () => {
    const root = await tempDir();
    await expect(readRecord(root)).rejects.toThrow("has no .starters.json");
    await writeTree(root, { ".starters.json": '{ "layers": [] }' });
    await expect(readRecord(root)).rejects.toThrow('needs a project "name"');
  });
});

test("deepMerge merges objects and arrays, and names differing values", () => {
  const ours = { scripts: { a: "1", b: "2" }, list: ["x"] };
  const overlay = { scripts: { b: "3", c: "4" }, list: ["x", "y"] };
  const differences: Difference[] = [];
  expect(deepMerge(ours, overlay, { differences })).toEqual({
    scripts: { a: "1", b: "3", c: "4" },
    list: ["x", "y"],
  });
  expect(differences).toEqual([{ key: "scripts.b", value: "3" }]);
  expect(deepMerge(ours, overlay, { keepBase: true })).toEqual({
    scripts: { a: "1", b: "2", c: "4" },
    list: ["x", "y"],
  });
});
