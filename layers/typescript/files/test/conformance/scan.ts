// Finds imports that cross a workspace boundary the project has not allowed.
// The policy (test/conformance/policy.ts) names, for every workspace, the
// workspaces it may import and the paths of each workspace that others may
// reach. Lint import rules cannot hold this because they do not know the
// workspace layout; this scan reads it from package.json.

import { readFileSync } from "node:fs";
import { dirname, join, normalize, relative } from "node:path";

export type BoundaryPolicy = {
  /** Every workspace directory and the workspaces it may import. */
  readonly imports: Readonly<Record<string, readonly string[]>>;
  /**
   * Paths inside a workspace that other workspaces may import, with
   * everything under them; a workspace not listed exposes everything.
   */
  readonly surfaces: Readonly<Record<string, readonly string[]>>;
};

export type Violation = {
  readonly file: string;
  readonly specifier: string;
  readonly rule: "unlisted_workspace" | "workspace_import" | "private_path";
};

type Workspace = { readonly dir: string; readonly name: string };

const sourceGlob = new Bun.Glob("**/*.{ts,tsx,mts,cts,js,jsx,mjs}");
// Dot directories are scanned (config such as .storybook imports code too);
// tool output and local state are not.
const skippedDirs =
  /(^|\/)(node_modules|dist|\.git|\.output|\.vercel|\.vinxi|\.turbo|\.tanstack|\.convex|\.cache|\.worktrees|\.scratch|_generated)\//;
// import ... from "x", export ... from "x", import "x", import("x"), require("x")
const importPattern =
  /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)["']([^"']+)["']/g;

function workspacesOf(root: string): Workspace[] {
  const manifest: { workspaces?: string[] } = JSON.parse(
    readFileSync(join(root, "package.json"), "utf8"),
  );
  const workspaces: Workspace[] = [];
  for (const pattern of manifest.workspaces ?? [])
    for (const path of new Bun.Glob(`${pattern}/package.json`).scanSync({
      cwd: root,
    })) {
      const { name }: { name: string } = JSON.parse(
        readFileSync(join(root, path), "utf8"),
      );
      workspaces.push({ dir: dirname(path), name });
    }
  return workspaces;
}

/** The project-relative path an import refers to, or null for an npm package. */
function resolveImport(
  file: string,
  specifier: string,
  workspaces: readonly Workspace[],
): string | null {
  if (specifier.startsWith("."))
    return normalize(join(dirname(file), specifier));
  for (const workspace of workspaces)
    if (
      specifier === workspace.name ||
      specifier.startsWith(`${workspace.name}/`)
    )
      return join(workspace.dir, specifier.slice(workspace.name.length));
  return null;
}

/** Whether `path` is `folder` or inside it, segment by segment. */
function within(path: string, folder: string): boolean {
  const prefix = folder.replace(/\/$/, "");
  return path === prefix || path.startsWith(`${prefix}/`);
}

function owner(
  path: string,
  workspaces: readonly Workspace[],
): Workspace | undefined {
  return workspaces.find((workspace) => within(path, workspace.dir));
}

function specifiersIn(source: string): string[] {
  const code = source
    .split("\n")
    .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line))
    .join("\n");
  return [...code.matchAll(importPattern)].flatMap((match) =>
    match[1] === undefined ? [] : [match[1]],
  );
}

function checkImport(
  policy: BoundaryPolicy,
  from: Workspace,
  targetPath: string,
  workspaces: readonly Workspace[],
): Violation["rule"] | null {
  const to = owner(targetPath, workspaces);
  if (to === undefined || to.dir === from.dir) return null;
  if (!policy.imports[from.dir]?.includes(to.dir)) return "workspace_import";
  const surface = policy.surfaces[to.dir];
  const inside = relative(to.dir, targetPath);
  if (surface !== undefined && !surface.some((path) => within(inside, path)))
    return "private_path";
  return null;
}

/** Every boundary violation in the project at `root`, in file order. */
export function scanRepository(
  root: string,
  policy: BoundaryPolicy,
): Violation[] {
  const workspaces = workspacesOf(root);
  const violations: Violation[] = [];
  for (const workspace of workspaces)
    if (policy.imports[workspace.dir] === undefined)
      violations.push({
        file: `${workspace.dir}/package.json`,
        specifier: workspace.name,
        rule: "unlisted_workspace",
      });

  const files = [...sourceGlob.scanSync({ cwd: root, dot: true })]
    .filter((file) => !skippedDirs.test(file))
    .sort();
  for (const file of files) {
    const from = owner(file, workspaces);
    if (from === undefined) continue;
    const source = readFileSync(join(root, file), "utf8");
    for (const specifier of specifiersIn(source)) {
      const target = resolveImport(file, specifier, workspaces);
      const rule =
        target === null ? null : checkImport(policy, from, target, workspaces);
      if (rule !== null) violations.push({ file, specifier, rule });
    }
  }
  return violations;
}
