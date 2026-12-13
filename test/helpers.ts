// Builds projects in temporary directories without Git, formatting or
// installs: applying layers is all these tests exercise.
import { afterAll } from "bun:test";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { applyLayer, type Project, recordLayers } from "../src/apply";
import { defaultLayersRoot } from "../src/commands";
import { loadRegistry, plan, type Registry } from "../src/layers";

const roots: string[] = [];
afterAll(async () => {
  for (const root of roots) await rm(root, { recursive: true, force: true });
});

export async function tempDir(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "starters-test-"));
  roots.push(root);
  return root;
}

/** Writes `files` (path to text) under `root`. */
export async function writeTree(
  root: string,
  files: Readonly<Record<string, string>>,
): Promise<void> {
  for (const [path, text] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await Bun.write(join(root, path), text);
  }
}

/** A layers root from `{ layer: { path: text } }`; `files/` paths included. */
export async function layersAt(
  layers: Readonly<Record<string, Readonly<Record<string, string>>>>,
): Promise<string> {
  const root = await tempDir();
  for (const [name, files] of Object.entries(layers))
    await writeTree(join(root, name), files);
  return root;
}

export function newProject(
  root: string,
  clash: Project["clash"] = "throw",
): Project {
  return {
    root,
    name: "demo-app",
    clash,
    reformat: new Set(),
    gaps: [],
    replaced: [],
  };
}

/** Applies what `new --layers` would, in a temporary directory. */
export async function build(
  requested: readonly string[],
  options: { layersRoot?: string; registry?: Registry } = {},
) {
  const registry =
    options.registry ??
    (await loadRegistry(options.layersRoot ?? defaultLayersRoot));
  const resolved = plan(registry, { requested, recipes: false });
  const project = newProject(join(await tempDir(), "app"));
  for (const layer of resolved.layers) await applyLayer(project, layer);
  await recordLayers(project, resolved.layers);
  const read = (path: string) => Bun.file(join(project.root, path)).text();
  return { project, read, registry, layers: resolved.layers };
}
