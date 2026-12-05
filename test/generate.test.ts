import { describe, expect, test } from "bun:test";
import { chmod, mkdir, mkdtemp, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { generate } from "../src/generate";

type Layers = Record<string, Record<string, string>>;

async function layersAt(layers: Layers): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "starters-layers-"));
  for (const [layer, files] of Object.entries(layers))
    for (const [path, text] of Object.entries(files)) {
      const file = join(root, layer, path);
      await mkdir(dirname(file), { recursive: true });
      await Bun.write(file, text);
    }
  return root;
}

async function build(layers: Layers, order = Object.keys(layers)) {
  const layersRoot = await layersAt(layers);
  const target = join(await mkdtemp(join(tmpdir(), "starters-out-")), "app");
  const result = await generate({
    layersRoot,
    layers: order,
    name: "demo-app",
    target,
  });
  const read = (path: string) => Bun.file(join(target, path)).text();
  return { layersRoot, target, result, read };
}

describe("generate", () => {
  test("a later layer replaces a file and keeps the others", async () => {
    const { read, result } = await build({
      base: { "a.txt": "base a", "b.txt": "base b" },
      over: { "a.txt": "over a" },
    });
    expect(await read("a.txt")).toBe("over a");
    expect(await read("b.txt")).toBe("base b");
    expect(result.files).toEqual(["a.txt", "b.txt"]);
  });

  test("a merge file deep-merges JSON and appends missing array values", async () => {
    const { read, result } = await build({
      base: {
        "package.json": JSON.stringify({
          scripts: { lint: "biome", test: "bun test" },
          workspaces: ["apps/*"],
        }),
      },
      over: {
        "package.merge.json": JSON.stringify({
          scripts: { test: "turbo run test" },
          workspaces: ["apps/*", "packages/*"],
        }),
      },
    });
    expect(JSON.parse(await read("package.json"))).toEqual({
      scripts: { lint: "biome", test: "turbo run test" },
      workspaces: ["apps/*", "packages/*"],
    });
    expect(result.reformat).toEqual(["package.json"]);
  });

  test("a merge file without a base is refused", async () => {
    await expect(
      build({ base: { "a.txt": "a" }, over: { "x.merge.json": "{}" } }),
    ).rejects.toThrow("no earlier layer has");
  });

  test("partials fill includes and are not emitted", async () => {
    const { read, result } = await build({
      base: {
        "AGENTS.md": "# Rules\n<!-- include: stack.md -->\nEnd\n",
        ".gitignore": "node_modules/\n# include: gitignore\n",
      },
      over: {
        "_partials/stack.md": "Stack text\n<!-- include: flag.md -->\n",
        "_partials/flag.md": "Flag text\n",
        "_partials/gitignore": ".output/\n",
      },
    });
    expect(await read("AGENTS.md")).toBe(
      "# Rules\nStack text\nFlag text\nEnd\n",
    );
    expect(await read(".gitignore")).toBe("node_modules/\n.output/\n");
    expect(result.files).toEqual([".gitignore", "AGENTS.md"]);
  });

  test("the project name replaces the placeholder in paths and text, which then wants the formatter", async () => {
    const { read, result } = await build({
      base: { "__PROJECT__/name.txt": "@__PROJECT__/ui", "plain.txt": "x" },
    });
    expect(await read("demo-app/name.txt")).toBe("@demo-app/ui");
    expect(result.reformat).toEqual(["demo-app/name.txt"]);
  });

  test("the env placeholder becomes the upper-case name with underscores", async () => {
    const { read } = await build({
      base: { ".env.example": "__PROJECT_ENV___PORT=8080 # __PROJECT__\n" },
    });
    expect(await read(".env.example")).toBe("DEMO_APP_PORT=8080 # demo-app\n");
  });

  test("an executable file stays executable", async () => {
    const layersRoot = await layersAt({ base: { "hook.sh": "#!/bin/sh\n" } });
    await chmod(join(layersRoot, "base/hook.sh"), 0o755);
    const target = join(await mkdtemp(join(tmpdir(), "starters-out-")), "app");
    await generate({ layersRoot, layers: ["base"], name: "demo", target });
    expect((await stat(join(target, "hook.sh"))).mode & 0o111).not.toBe(0);
  });

  test("a non-empty target and a bad name are refused", async () => {
    const { layersRoot, target } = await build({ base: { "a.txt": "a" } });
    await expect(
      generate({ layersRoot, layers: ["base"], name: "demo", target }),
    ).rejects.toThrow("not empty");
    await expect(
      generate({
        layersRoot,
        layers: ["base"],
        name: "Demo App",
        target: join(target, "fresh"),
      }),
    ).rejects.toThrow("lower case");
  });
});
