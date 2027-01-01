// Applies layers to a project directory. `new` and `add` share this path;
// they differ in what happens when the project already has something:
// building a new project, a clash is a defect in the layers and throws;
// adding to an existing one, the project's own file wins and the clash is
// reported, with the layer's APPLY.md, for the agent to finish by hand.
//
// For each layer, in order:
// - Each file under files/ is copied unless the project has it. A path the
//   layer `replaces` is overwritten in a new project, and in an existing one
//   only while it is the generator's own: byte-identical to what `new` would
//   produce from the project's layers (`Project.generated`) or written by
//   this run.
//   `<name>.merge.json` deep-merges into the project's `<name>.json`
//   instead: objects merge by key, arrays append the values they lack,
//   any other differing value is the later layer's in a new project and
//   the project's own, reported, in an existing one.
// - GUIDE.md becomes docs/layers/<name>.md, and AGENTS.md's layer list gets
//   a line linking it.
// - Each insert goes above its anchor (src/anchors.ts).
// - `__PROJECT__` in paths and text becomes the project name, and
//   `__PROJECT_ENV__` its environment-variable prefix.

import { chmod, mkdir, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { insertAbove } from "./anchors";
import type { Insert, Layer } from "./layers";

export const projectToken = "__PROJECT__";
/**
 * The placeholder for the project's environment-variable prefix, so two
 * generated projects on one machine never read each other's variables.
 */
export const projectEnvToken = "__PROJECT_ENV__";

const mergeSuffix = ".merge.json";

/** Lower-case npm-style name, usable as a package scope and a directory. */
export function isProjectName(name: string): boolean {
  return /^[a-z][a-z0-9-]*$/.test(name);
}

/** The environment-variable prefix of a project: `my-rig` gives `MY_RIG`. */
export function envPrefixOf(name: string): string {
  return name.toUpperCase().replaceAll("-", "_");
}

export function substitute(text: string, name: string): string {
  return text
    .replaceAll(projectEnvToken, envPrefixOf(name))
    .replaceAll(projectToken, name);
}

/** What applying a layer did not do, for `add` to report. */
export type Gap = {
  readonly layer: string;
  readonly path: string;
  readonly problem:
    | "exists"
    | "no-merge-target"
    | "not-plain-json"
    | "differs"
    | "no-file"
    | "no-anchor";
  /** The layer's version of a file the project already has. */
  readonly source?: string;
  readonly anchor?: string;
  /** For `differs`: the dotted key and the layer's value the project kept its own for. */
  readonly key?: string;
  readonly value?: unknown;
};

export type Project = {
  readonly root: string;
  readonly name: string;
  /** A new project throws on a clash; adding to an existing one reports it. */
  readonly clash: "throw" | "report";
  /** Project paths the generator wrote, which the formatter then fixes. */
  readonly written: Set<string>;
  readonly gaps: Gap[];
  /**
   * For `add`: the file `new` would produce at a path from the layers the
   * project already has, if any.
   */
  readonly generated?: (path: string) => Promise<string | undefined>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** A value `deepMerge` found in both with different contents. */
export type Difference = { readonly key: string; readonly value: unknown };

/**
 * Objects merge by key and arrays append missing values. Where both hold a
 * different other value, `overlay` wins, or with `keepBase` the base keeps
 * its own; either way `differences` collects the dotted key and the
 * overlay's value.
 */
export function deepMerge(
  base: unknown,
  overlay: unknown,
  options: {
    keepBase?: boolean;
    differences?: Difference[];
    path?: string;
  } = {},
): unknown {
  const path = options.path ?? "";
  if (Array.isArray(base) && Array.isArray(overlay)) {
    const seen = new Set(base.map((value) => JSON.stringify(value)));
    return [
      ...base,
      ...overlay.filter((value) => !seen.has(JSON.stringify(value))),
    ];
  }
  if (isRecord(base) && isRecord(overlay)) {
    const result: Record<string, unknown> = { ...base };
    for (const [key, value] of Object.entries(overlay)) {
      const at = path === "" ? key : `${path}.${key}`;
      result[key] =
        key in base
          ? deepMerge(base[key], value, { ...options, path: at })
          : value;
    }
    return result;
  }
  if (JSON.stringify(base) === JSON.stringify(overlay)) return base;
  options.differences?.push({ key: path, value: overlay });
  return options.keepBase === true ? base : overlay;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Records a gap, or throws when building a new project. */
function gap(project: Project, entry: Gap): void {
  if (project.clash === "throw")
    throw new Error(
      `Layer ${entry.layer}: ${entry.problem} at ${entry.path}${entry.anchor === undefined ? "" : ` (starters:${entry.anchor})`}.`,
    );
  project.gaps.push(entry);
}

async function writeFile(
  project: Project,
  path: string,
  text: string,
): Promise<void> {
  const target = join(project.root, path);
  await mkdir(dirname(target), { recursive: true });
  await Bun.write(target, text);
  project.written.add(path);
}

async function mergeFile(
  project: Project,
  layer: Layer,
  path: string,
  overlayText: string,
): Promise<void> {
  const targetPath = `${path.slice(0, -mergeSuffix.length)}.json`;
  const target = Bun.file(join(project.root, targetPath));
  if (!(await target.exists())) {
    gap(project, {
      layer: layer.name,
      path: targetPath,
      problem: "no-merge-target",
    });
    return;
  }
  const base = parseJson(await target.text());
  const overlay = parseJson(overlayText);
  if (base === undefined || overlay === undefined) {
    gap(project, {
      layer: layer.name,
      path: targetPath,
      problem: "not-plain-json",
    });
    return;
  }
  // A new project takes the later layer's value; an existing one keeps its
  // own and reports the layer's.
  const differences: Difference[] = [];
  const keepBase = project.clash === "report";
  const merged = deepMerge(base, overlay, { keepBase, differences });
  if (keepBase)
    for (const { key, value } of differences)
      gap(project, {
        layer: layer.name,
        path: targetPath,
        problem: "differs",
        key,
        value,
      });
  await writeFile(project, targetPath, `${JSON.stringify(merged, null, 2)}\n`);
}

/** Whether `layer` may overwrite the project's differing file at `path`. */
async function mayReplace(
  project: Project,
  layer: Layer,
  path: string,
  current: string,
): Promise<boolean> {
  if (!layer.replaces.some((entry) => substitute(entry, project.name) === path))
    return false;
  if (project.clash === "throw" || project.written.has(path)) return true;
  return current === (await project.generated?.(path));
}

async function copyFile(
  project: Project,
  layer: Layer,
  source: string,
  path: string,
): Promise<void> {
  const text = substitute(await Bun.file(source).text(), project.name);
  const existing = Bun.file(join(project.root, path));
  if (await existing.exists()) {
    const current = await existing.text();
    // The same file again (an add run twice) is no clash.
    if (current === text) return;
    if (!(await mayReplace(project, layer, path, current))) {
      gap(project, { layer: layer.name, path, problem: "exists", source });
      return;
    }
  }
  await writeFile(project, path, text);
  if (((await stat(source)).mode & 0o111) !== 0)
    await chmod(join(project.root, path), 0o755);
}

async function copyFiles(project: Project, layer: Layer): Promise<void> {
  const root = join(layer.dir, "files");
  if (!(await stat(root).catch(() => null))?.isDirectory()) return;
  const paths = [...new Bun.Glob("**").scanSync({ cwd: root, dot: true })];
  for (const path of paths.sort()) {
    const source = join(root, path);
    const projectPath = substitute(path, project.name);
    if (path.endsWith(mergeSuffix))
      await mergeFile(
        project,
        layer,
        projectPath,
        substitute(await Bun.file(source).text(), project.name),
      );
    else await copyFile(project, layer, source, projectPath);
  }
}

async function insert(
  project: Project,
  layer: Layer,
  entry: Insert,
): Promise<void> {
  const file = Bun.file(join(project.root, entry.file));
  if (!(await file.exists())) {
    gap(project, {
      layer: layer.name,
      path: entry.file,
      problem: "no-file",
      anchor: entry.at,
    });
    return;
  }
  const result = insertAbove(
    await file.text(),
    entry.at,
    substitute(entry.text, project.name),
  );
  if (result.outcome === "no-anchor")
    gap(project, {
      layer: layer.name,
      path: entry.file,
      problem: "no-anchor",
      anchor: entry.at,
    });
  if (result.outcome === "inserted")
    await writeFile(project, entry.file, result.text);
}

/** Where a layer's guide goes in the project. */
export function guidePath(layer: Layer): string {
  return `docs/layers/${layer.name}.md`;
}

/** The line AGENTS.md's layer list gets for `layer`. */
export function agentsLine(layer: Layer): string {
  return `- [${layer.name}](${guidePath(layer)}): ${layer.title}`;
}

/** Applies one layer to the project. */
export async function applyLayer(
  project: Project,
  layer: Layer,
): Promise<void> {
  await copyFiles(project, layer);
  await copyFile(project, layer, join(layer.dir, "GUIDE.md"), guidePath(layer));
  await insert(project, layer, {
    file: "AGENTS.md",
    at: "layers",
    text: agentsLine(layer),
  });
  for (const entry of layer.inserts) await insert(project, layer, entry);
}

/** Where a project records its name and layers, for `add`. */
export const recordPath = ".starters.json";

/** What `new` recorded about a project. */
export type ProjectRecord = {
  readonly name: string;
  readonly layers: readonly string[];
};

/** Records the project's name and layers in `.starters.json`, for `add`. */
export async function recordLayers(
  project: Project,
  layers: readonly Layer[],
): Promise<void> {
  const record: ProjectRecord = {
    name: project.name,
    layers: layers.map((layer) => layer.name),
  };
  await writeFile(project, recordPath, `${JSON.stringify(record, null, 2)}\n`);
}

/** The project's record; `add` works on projects `new` generated. */
export async function readRecord(root: string): Promise<ProjectRecord> {
  const file = Bun.file(join(root, recordPath));
  if (!(await file.exists()))
    throw new Error(
      `${root} has no ${recordPath}; \`add\` works only on projects \`new\` generated. ` +
        `An older project lists its layers in package.json "starters.layers": move them to ${recordPath} ` +
        `as {"name", "layers"}, adding "typescript" after "baseline" and, with local-server, "rust".`,
    );
  const record = parseJson(await file.text());
  const fields: { name?: unknown; layers?: unknown } = isRecord(record)
    ? record
    : {};
  const { name, layers } = fields;
  if (
    typeof name !== "string" ||
    !isProjectName(name) ||
    !Array.isArray(layers) ||
    !layers.every((layer) => typeof layer === "string")
  )
    throw new Error(
      `${join(root, recordPath)} needs a project "name" and a list of "layers".`,
    );
  // Older projects already have these files under the original layer.
  // Reapplying them on an unrelated add would merge defaults into edited files.
  const present = [...layers];
  if (present.includes("local-server") && !present.includes("bun-app"))
    present.push("bun-app");
  if (present.includes("web-app") && !present.includes("browser-tests"))
    present.push("browser-tests");
  return { name, layers: present };
}
