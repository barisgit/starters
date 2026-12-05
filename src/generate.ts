// Turns a stack of layers into a project. The rules, applied in layer order:
// - A file replaces the file at the same path from an earlier layer.
// - `<name>.merge.json` deep-merges into `<name>.json` from an earlier layer:
//   objects merge by key, arrays append the values they lack, and anything
//   else is replaced.
// - Files under `_partials/` are not emitted. A line `<!-- include: <file> -->`
//   (or `# include: <file>` in files with `#` comments) in an emitted file is
//   replaced by `_partials/<file>`, so a later layer can fill a section of an
//   earlier layer's file. Partials may include partials.
// - `__PROJECT__` in any path or file becomes the project name, and
//   `__PROJECT_ENV__` its environment-variable prefix (upper case, `-` as `_`).

import { chmod, mkdir, readdir, stat } from "node:fs/promises";
import { dirname, join } from "node:path";

/** The placeholder the generator replaces with the project name. */
export const projectToken = "__PROJECT__";
/**
 * The placeholder for the project's environment-variable prefix, so two
 * generated projects on one machine never read each other's variables.
 */
export const projectEnvToken = "__PROJECT_ENV__";

const mergeSuffix = ".merge.json";
const partialsDir = "_partials/";
const includePattern = /^(?:<!-- include: (\S+) -->|# include: (\S+))$/gm;

/** A file of the project being built. */
type ProjectFile = {
  text: string;
  executable: boolean;
  /** Written by a JSON merge, so its formatting is the serializer's. */
  merged: boolean;
};

export type GenerateOptions = {
  /** Directory holding one directory per layer. */
  readonly layersRoot: string;
  readonly layers: readonly string[];
  readonly name: string;
  /** Must not exist or be empty. */
  readonly target: string;
};

export type GenerateResult = {
  /** Project-relative paths of every written file. */
  readonly files: readonly string[];
  /**
   * Project-relative paths of the files the generator rewrote: a JSON merge
   * or a substituted name changes their line lengths and import order, so
   * they want the formatter.
   */
  readonly reformat: readonly string[];
};

/** Lower-case npm-style name, usable as a package scope and a directory. */
export function isProjectName(name: string): boolean {
  return /^[a-z][a-z0-9-]*$/.test(name);
}

/** The environment-variable prefix of a project: `my-rig` gives `MY_RIG`. */
export function envPrefixOf(name: string): string {
  return name.toUpperCase().replaceAll("-", "_");
}

/** Replaces both placeholders in a path or a file's text. */
function substitute(text: string, name: string): string {
  return text
    .replaceAll(projectEnvToken, envPrefixOf(name))
    .replaceAll(projectToken, name);
}

/** Builds the project described by `options` into its target directory. */
export async function generate(
  options: GenerateOptions,
): Promise<GenerateResult> {
  if (!isProjectName(options.name))
    throw new Error(
      `Project name "${options.name}" must be lower case letters, digits and dashes, starting with a letter.`,
    );
  await requireEmpty(options.target);

  const files = new Map<string, ProjectFile>();
  for (const layer of options.layers)
    await applyLayer(files, options.layersRoot, layer);

  const written: string[] = [];
  const reformat: string[] = [];
  for (const [path, file] of [...files].sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    if (path.startsWith(partialsDir)) continue;
    const outputPath = join(options.target, substitute(path, options.name));
    const resolved = resolveIncludes(path, file.text, files);
    const text = substitute(resolved, options.name);
    await mkdir(dirname(outputPath), { recursive: true });
    await Bun.write(outputPath, text);
    if (file.executable) await chmod(outputPath, 0o755);
    written.push(path);
    if (file.merged || text !== resolved)
      reformat.push(substitute(path, options.name));
  }
  return { files: written, reformat };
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

async function applyLayer(
  files: Map<string, ProjectFile>,
  layersRoot: string,
  layer: string,
): Promise<void> {
  const root = join(layersRoot, layer);
  const info = await stat(root).catch(() => null);
  if (info === null || !info.isDirectory())
    throw new Error(`Layer ${layer} has no directory at ${root}.`);

  const paths = [...new Bun.Glob("**").scanSync({ cwd: root, dot: true })];
  for (const path of paths.sort()) {
    const source = join(root, path);
    const text = await Bun.file(source).text();
    if (path.endsWith(mergeSuffix)) {
      mergeInto(files, path, text, layer);
      continue;
    }
    const executable = ((await stat(source)).mode & 0o111) !== 0;
    files.set(path, { text, executable, merged: false });
  }
}

function mergeInto(
  files: Map<string, ProjectFile>,
  path: string,
  text: string,
  layer: string,
): void {
  const targetPath = `${path.slice(0, -mergeSuffix.length)}.json`;
  const base = files.get(targetPath);
  if (base === undefined)
    throw new Error(
      `${layer}/${path} merges into ${targetPath}, which no earlier layer has.`,
    );
  const merged = deepMerge(
    parseJson(base.text, targetPath),
    parseJson(text, path),
  );
  files.set(targetPath, {
    text: `${JSON.stringify(merged, null, 2)}\n`,
    executable: base.executable,
    merged: true,
  });
}

function parseJson(text: string, path: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(
      `${path} is not plain JSON (merged files take no comments).`,
      {
        cause: error,
      },
    );
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Objects merge by key, arrays append missing values, else `overlay` wins. */
export function deepMerge(base: unknown, overlay: unknown): unknown {
  if (Array.isArray(base) && Array.isArray(overlay)) {
    const seen = new Set(base.map((value) => JSON.stringify(value)));
    return [
      ...base,
      ...overlay.filter((value) => !seen.has(JSON.stringify(value))),
    ];
  }
  if (isRecord(base) && isRecord(overlay)) {
    const result: Record<string, unknown> = { ...base };
    for (const [key, value] of Object.entries(overlay))
      result[key] = key in base ? deepMerge(base[key], value) : value;
    return result;
  }
  return overlay;
}

function resolveIncludes(
  path: string,
  text: string,
  files: ReadonlyMap<string, ProjectFile>,
  seen: readonly string[] = [],
): string {
  return text.replace(includePattern, (_line, html?: string, hash?: string) => {
    const partialPath = `${partialsDir}${html ?? hash ?? ""}`;
    const partial = files.get(partialPath);
    if (partial === undefined)
      throw new Error(`${path} includes ${partialPath}, which no layer has.`);
    if (seen.includes(partialPath))
      throw new Error(`${partialPath} includes itself.`);
    // A partial may include further partials, so a flag can fill a section
    // of its template's partial.
    return resolveIncludes(partialPath, partial.text.trimEnd(), files, [
      ...seen,
      partialPath,
    ]);
  });
}
