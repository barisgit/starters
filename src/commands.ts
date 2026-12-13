// The two commands as functions: `createProject` (`bun run new`) and
// `addLayer` (`bun run add`). Both resolve layers (src/layers.ts), apply them
// in order (src/apply.ts), record them in package.json and format what the
// generator rewrote. A new project also gets Git and its root layer's
// lockfile, pruned to the layers it uses.

import { readdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import {
  applyLayer,
  type Gap,
  isProjectName,
  type Project,
  recordedLayers,
  recordLayers,
  substitute,
} from "./apply";
import {
  type Layer,
  loadRegistry,
  type Plan,
  plan,
  rootCapability,
  undeclaredInserts,
} from "./layers";

const repoRoot = resolve(import.meta.dir, "..");
export const defaultLayersRoot = join(repoRoot, "layers");

async function run(command: string[], cwd: string): Promise<void> {
  const child = Bun.spawn(command, { cwd, stdout: "ignore", stderr: "pipe" });
  const code = await child.exited;
  if (code !== 0)
    throw new Error(
      `${command.join(" ")} failed in ${cwd}:\n${await child.stderr.text()}`,
    );
}

/** JSON merges and the substituted name change line lengths and import order. */
async function format(project: Project): Promise<void> {
  if (project.reformat.size === 0) return;
  await run(
    [
      join(repoRoot, "node_modules/.bin/biome"),
      "check",
      "--write",
      "--linter-enabled=false",
      "--files-ignore-unknown=true",
      "--no-errors-on-unmatched",
      ...project.reformat,
    ],
    project.root,
  );
}

async function requireEmpty(target: string): Promise<void> {
  const entries = await readdir(target).catch((error: unknown) => {
    if (error instanceof Error && "code" in error && error.code === "ENOENT")
      return [];
    throw error;
  });
  if (entries.length > 0)
    throw new Error(`Target ${target} is not empty; choose a new directory.`);
}

function rootLayerOf(layers: readonly Layer[]): Layer | undefined {
  return layers.find((layer) => layer.provides.includes(rootCapability));
}

export type CreateOptions = {
  readonly target: string;
  readonly name: string;
  readonly layers: readonly string[];
  readonly layersRoot?: string;
  /** For the union lockfile: keep conflicting layers and skip the lockfile. */
  readonly union?: boolean;
};

/** Generates a project into `target`, which must not exist or be empty. */
export async function createProject(options: CreateOptions): Promise<Plan> {
  if (!isProjectName(options.name))
    throw new Error(
      `Project name "${options.name}" must be lower case letters, digits and dashes, starting with a letter.`,
    );
  await requireEmpty(options.target);
  const registry = await loadRegistry(options.layersRoot ?? defaultLayersRoot);
  const resolved = plan(registry, {
    requested: options.layers,
    recipes: false,
    allowConflicts: options.union === true,
  });
  const undeclared = undeclaredInserts(resolved.layers);
  if (undeclared.length > 0)
    throw new Error(
      `Inserts into anchors no layer declares: ${undeclared.map(({ layer, insert }) => `${layer} -> ${insert.file} starters:${insert.at}`).join(", ")}.`,
    );
  const project: Project = {
    root: options.target,
    name: options.name,
    // The union lockfile's project keeps the first of two clashing files.
    clash: options.union === true ? "report" : "throw",
    reformat: new Set(),
    gaps: [],
    replaced: [],
  };
  for (const layer of resolved.layers) await applyLayer(project, layer);
  await recordLayers(project, resolved.layers);
  await run(["git", "init", "--quiet", "-b", "main"], project.root);
  await format(project);
  // The root layer's bun.lock covers every supported layer. Bun drops what
  // this project does not use, resolving the rest from the lockfile, so the
  // project passes `bun install --frozen-lockfile`.
  const root = rootLayerOf(resolved.layers);
  const lock = root === undefined ? null : Bun.file(join(root.dir, "bun.lock"));
  if (options.union !== true && lock !== null && (await lock.exists())) {
    await Bun.write(
      join(project.root, "bun.lock"),
      substitute(await lock.text(), project.name),
    );
    await run([process.execPath, "install", "--lockfile-only"], project.root);
  }
  return resolved;
}

export type AddResult = {
  readonly plan: Plan;
  readonly gaps: readonly Gap[];
  /** `<file> <dotted key>` for each value a JSON merge replaced. */
  readonly replaced: readonly string[];
};

/** Adds `layer`, and the supported layers it requires, to a generated project. */
export async function addLayer(options: {
  readonly root: string;
  readonly layer: string;
  readonly layersRoot?: string;
}): Promise<AddResult> {
  const present = await recordedLayers(options.root);
  const manifest: { name?: unknown } = await Bun.file(
    join(options.root, "package.json"),
  ).json();
  if (typeof manifest.name !== "string" || !isProjectName(manifest.name))
    throw new Error(`${options.root}/package.json has no usable "name".`);
  const registry = await loadRegistry(options.layersRoot ?? defaultLayersRoot);
  const resolved = plan(registry, {
    present,
    requested: [options.layer],
    recipes: true,
  });
  const project: Project = {
    root: options.root,
    name: manifest.name,
    clash: "report",
    reformat: new Set(),
    gaps: [],
    replaced: [],
  };
  for (const layer of resolved.apply) await applyLayer(project, layer);
  await recordLayers(project, resolved.layers);
  await format(project);
  return { plan: resolved, gaps: project.gaps, replaced: project.replaced };
}
