// The two commands as functions: `createProject` (`bun run new`) and
// `addLayer` (`bun run add`). Both resolve layers (src/layers.ts), apply them
// in order (src/apply.ts), record them in package.json and format what the
// generator wrote. A new project also gets Git and its root layer's
// lockfile, pruned to the layers it uses. `add` regenerates the project's
// layers into a temporary directory when a layer replaces a file, to tell
// the generator's own file from one the project changed.

import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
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

/**
 * The environment without git's repository variables. A git hook exports
 * GIT_DIR and GIT_INDEX_FILE; a `git init` inheriting them reinitializes the
 * hook's repository (from a worktree, as bare) instead of the new project.
 */
function outsideGit(): Record<string, string | undefined> {
  return Object.fromEntries(
    Object.entries(Bun.env).filter(([key]) => !key.startsWith("GIT_")),
  );
}

async function run(command: string[], cwd: string): Promise<void> {
  const child = Bun.spawn(command, {
    cwd,
    env: outsideGit(),
    stdout: "ignore",
    stderr: "pipe",
  });
  const code = await child.exited;
  if (code !== 0)
    throw new Error(
      `${command.join(" ")} failed in ${cwd}:\n${await child.stderr.text()}`,
    );
}

/**
 * Formats and sorts imports in what the generator wrote: JSON merges,
 * inserts and the substituted name change line lengths and import order.
 */
async function format(project: Project): Promise<void> {
  if (project.written.size === 0) return;
  await run(
    [
      join(repoRoot, "node_modules/.bin/biome"),
      "check",
      "--write",
      "--linter-enabled=false",
      "--files-ignore-unknown=true",
      "--no-errors-on-unmatched",
      ...project.written,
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
    written: new Set(),
    gaps: [],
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
  const name = manifest.name;
  const generated = lazyGeneration(
    name,
    resolved.layers.filter((layer) => present.includes(layer.name)),
  );
  const project: Project = {
    root: options.root,
    name,
    clash: "report",
    written: new Set(),
    gaps: [],
    generated: generated.read,
  };
  try {
    for (const layer of resolved.apply) await applyLayer(project, layer);
  } finally {
    await generated.remove();
  }
  await recordLayers(project, resolved.layers);
  await format(project);
  return { plan: resolved, gaps: project.gaps };
}

/**
 * What `new` would produce from `layers` under `name`, generated into a
 * temporary directory on the first read.
 */
function lazyGeneration(name: string, layers: readonly Layer[]) {
  let root: Promise<string> | undefined;
  let made: string | undefined;
  const generate = async () => {
    const target = await mkdtemp(join(tmpdir(), "starters-generated-"));
    made = target;
    const copy: Project = {
      root: target,
      name,
      clash: "throw",
      written: new Set(),
      gaps: [],
    };
    for (const layer of layers) await applyLayer(copy, layer);
    await run(["git", "init", "--quiet"], target);
    await format(copy);
    return target;
  };
  return {
    async read(path: string): Promise<string | undefined> {
      root ??= generate();
      const file = Bun.file(join(await root, path));
      return (await file.exists()) ? file.text() : undefined;
    },
    async remove(): Promise<void> {
      if (made !== undefined) await rm(made, { recursive: true, force: true });
    },
  };
}
