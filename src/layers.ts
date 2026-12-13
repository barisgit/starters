// The layer registry: every directory under layers/ with a layer.json, and
// the rules that turn a request into an ordered set of layers. A layer
// provides capabilities and requires others; two layers providing one
// capability conflict, and a missing capability is filled by the one
// supported layer or part that provides it, or, of several, the one that
// does not clash with the project's root.

import { readdir } from "node:fs/promises";
import { join } from "node:path";

/**
 * `supported` layers make up new projects; a `part` is what several of them
 * share, brought in only as their requirement; `recipe` layers are only added.
 */
export const tiers = ["supported", "part", "recipe"] as const;
export type Tier = (typeof tiers)[number];

/** Text a layer puts directly above an anchor line in a project file. */
export type Insert = {
  readonly file: string;
  /** The anchor's name: the `x` of a `starters:x` comment. */
  readonly at: string;
  /** The lines to insert, each ending in a newline. */
  readonly text: string;
};

export type Layer = {
  readonly name: string;
  readonly tier: Tier;
  readonly provides: readonly string[];
  readonly requires: readonly string[];
  /** Anchor names this layer's files declare. */
  readonly anchors: readonly string[];
  readonly inserts: readonly Insert[];
  /**
   * Project paths whose file this layer's version replaces: a layer it
   * requires writes them, and this layer's differs for its combination.
   */
  readonly replaces: readonly string[];
  /**
   * For a root: the commands, in order, that install a new project's
   * dependencies and run its full gate (`bun run check:templates`).
   */
  readonly check: readonly (readonly string[])[];
  /** The layer's directory: files/, GUIDE.md, APPLY.md, layer.json. */
  readonly dir: string;
  /** The guide's title, its first line without the `# `. */
  readonly title: string;
};

export type Registry = ReadonlyMap<string, Layer>;

/** The capability every project needs exactly one provider of. */
export const rootCapability = "root";

/**
 * The root a project gets when none of its layers needs a particular one:
 * layers needing a root's own capability (`turbo`, `moon`) bring that root.
 */
export const defaultRoot = "turbo";

function fail(path: string, message: string): never {
  throw new Error(`${path}: ${message}`);
}

function stringList(value: unknown, path: string, key: string): string[] {
  if (!Array.isArray(value) || !value.every((item) => typeof item === "string"))
    fail(path, `"${key}" must be a list of strings.`);
  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * `text` is a string, whose last line may omit its newline, or a list of
 * lines; an empty line in either is a blank line to insert.
 */
function insertText(value: unknown, path: string): string {
  if (typeof value === "string")
    return value.endsWith("\n") ? value : `${value}\n`;
  return stringList(value, path, "inserts[].text")
    .map((line) => `${line}\n`)
    .join("");
}

type InsertJson = { file?: unknown; at?: unknown; text?: unknown };

function parseInsert(value: unknown, path: string): Insert {
  const json: InsertJson = isRecord(value) ? value : {};
  if (typeof json.file !== "string" || typeof json.at !== "string")
    fail(path, "each insert needs a string `file` and `at`.");
  return { file: json.file, at: json.at, text: insertText(json.text, path) };
}

type LayerJson = {
  name?: unknown;
  tier?: unknown;
  provides?: unknown;
  requires?: unknown;
  anchors?: unknown;
  inserts?: unknown;
  replaces?: unknown;
  check?: unknown;
};

/** Validates a parsed layer.json; `name` must match the directory. */
export function parseLayer(
  value: unknown,
  name: string,
  dir: string,
  title: string,
): Layer {
  const path = join(dir, "layer.json");
  if (!isRecord(value)) fail(path, "must be a JSON object.");
  const json: LayerJson = value;
  if (json.name !== name) fail(path, `"name" must be "${name}".`);
  const tier = tiers.find((candidate) => candidate === json.tier);
  if (tier === undefined) fail(path, `"tier" must be ${tiers.join(" or ")}.`);
  const inserts = json.inserts ?? [];
  if (!Array.isArray(inserts)) fail(path, `"inserts" must be a list.`);
  const check = json.check ?? [];
  if (!Array.isArray(check)) fail(path, `"check" must be a list of commands.`);
  return {
    name,
    tier,
    provides: stringList(json.provides, path, "provides"),
    requires: stringList(json.requires, path, "requires"),
    anchors: stringList(json.anchors ?? [], path, "anchors"),
    inserts: inserts.map((insert) => parseInsert(insert, path)),
    replaces: stringList(json.replaces ?? [], path, "replaces"),
    check: check.map((command) => stringList(command, path, "check[]")),
    dir,
    title,
  };
}

/** Reads every layer under `root`. */
export async function loadRegistry(root: string): Promise<Registry> {
  const registry = new Map<string, Layer>();
  const entries = await readdir(root, { withFileTypes: true });
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (!entry.isDirectory()) continue;
    const dir = join(root, entry.name);
    const guide = await Bun.file(join(dir, "GUIDE.md")).text();
    const title = guide.split("\n", 1)[0]?.replace(/^# /, "") ?? "";
    const json: unknown = await Bun.file(join(dir, "layer.json")).json();
    registry.set(entry.name, parseLayer(json, entry.name, dir, title));
  }
  return registry;
}

function layerNamed(registry: Registry, name: string): Layer {
  const layer = registry.get(name);
  if (layer === undefined)
    throw new Error(
      `Unknown layer "${name}". Layers: ${[...registry.keys()].join(", ")}.`,
    );
  return layer;
}

/** Whether `layer` provides a capability some chosen layer already does. */
function clashes(layer: Layer, chosen: ReadonlyMap<string, Layer>): boolean {
  return [...chosen.values()].some((other) =>
    other.provides.some((capability) => layer.provides.includes(capability)),
  );
}

/**
 * The supported layer or part providing `capability`, which `needer`
 * requires. Of several, the one that clashes with no chosen layer, so the
 * root decides (turbo and the moon-bun part both provide Bun workspaces);
 * undefined while that is undecided and the root is not chosen yet.
 */
function provider(
  registry: Registry,
  needer: string,
  capability: string,
  chosen?: ReadonlyMap<string, Layer>,
): Layer | undefined {
  const candidates = [...registry.values()].filter(
    (candidate) =>
      candidate.tier !== "recipe" && candidate.provides.includes(capability),
  );
  const fitting = candidates.filter(
    (candidate) => chosen === undefined || !clashes(candidate, chosen),
  );
  const [only, ...others] = fitting.length > 0 ? fitting : candidates;
  if (only === undefined)
    throw new Error(
      `${needer} requires "${capability}", which no supported layer or part provides.`,
    );
  if (others.length === 0) return only;
  if (chosen !== undefined && !hasRoot(chosen)) return undefined;
  throw new Error(
    `${needer} requires "${capability}": choose one of ${[only, ...others].map((candidate) => candidate.name).join(", ")}.`,
  );
}

function hasRoot(chosen: ReadonlyMap<string, Layer>): boolean {
  return [...chosen.values()].some((layer) =>
    layer.provides.includes(rootCapability),
  );
}

/**
 * Adds the providers of every missing requirement, transitively, except the
 * root, which `plan` picks once every other requirement is known, and a
 * requirement the root decides, filled once it is chosen.
 */
function fill(registry: Registry, chosen: Map<string, Layer>): void {
  const pending = [...chosen.values()];
  for (let layer = pending.pop(); layer; layer = pending.pop())
    for (const capability of layer.requires) {
      if (capability === rootCapability) continue;
      const provided = [...chosen.values()].some((candidate) =>
        candidate.provides.includes(capability),
      );
      if (provided) continue;
      const added = provider(registry, layer.name, capability, chosen);
      if (added === undefined) continue;
      chosen.set(added.name, added);
      pending.push(added);
    }
}

/** The root for a project whose layers need none in particular. */
function rootOf(registry: Registry): Layer {
  const fallback = registry.get(defaultRoot);
  if (fallback?.provides.includes(rootCapability)) return fallback;
  const root = provider(registry, "every project", rootCapability);
  if (root === undefined) throw new Error("every project requires a root.");
  return root;
}

/** A part is asked for only with a layer that requires it, never alone. */
function refuseLoneParts(
  registry: Registry,
  layers: readonly Layer[],
  requested: readonly string[],
): void {
  const requires = (layer: Layer, part: Layer) =>
    layer.requires.some((capability) => part.provides.includes(capability));
  const parts = layers.filter(
    (layer) => layer.tier === "part" && requested.includes(layer.name),
  );
  for (const part of parts)
    if (!layers.some((layer) => requires(layer, part))) {
      const users = [...registry.values()].filter((layer) =>
        requires(layer, part),
      );
      throw new Error(
        `${part.name} is part of ${users.map((layer) => layer.name).join(", ")}; ask for one of those.`,
      );
    }
}

function refuseConflicts(layers: readonly Layer[]): void {
  const byCapability = new Map<string, string[]>();
  for (const layer of layers)
    for (const capability of layer.provides)
      byCapability.set(capability, [
        ...(byCapability.get(capability) ?? []),
        layer.name,
      ]);
  for (const [capability, names] of byCapability)
    if (names.length > 1)
      throw new Error(
        `${names.join(" and ")} both provide "${capability}"; choose one.`,
      );
}

/**
 * Providers before the layers requiring them; among layers whose
 * requirements are met, `present` ones keep their order first, then by name.
 */
function ordered(
  layers: readonly Layer[],
  present: readonly string[],
): Layer[] {
  const rank = (layer: Layer) => {
    const index = present.indexOf(layer.name);
    return index === -1 ? present.length : index;
  };
  const remaining = [...layers].sort(
    (a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name),
  );
  const result: Layer[] = [];
  while (remaining.length > 0) {
    const index = remaining.findIndex((layer) =>
      layer.requires.every(
        (capability) =>
          !remaining.some(
            (other) => other !== layer && other.provides.includes(capability),
          ),
      ),
    );
    if (index === -1)
      throw new Error(
        `${remaining.map((layer) => layer.name).join(", ")} require each other in a cycle.`,
      );
    result.push(...remaining.splice(index, 1));
  }
  return result;
}

export type PlanOptions = {
  /** Layers the project already has, in their applied order. */
  readonly present?: readonly string[];
  /** Layers asked for by name. */
  readonly requested: readonly string[];
  /** Whether recipes may be asked for (`add`) or not (`new`). */
  readonly recipes: boolean;
  /** For the union lockfile only: keep layers that provide the same capability. */
  readonly allowConflicts?: boolean;
};

export type Plan = {
  /** Every layer of the project, in applying order. */
  readonly layers: readonly Layer[];
  /** The layers to apply now: new ones and those asked for again. */
  readonly apply: readonly Layer[];
};

/** Resolves a request against the registry and the project's layers. */
export function plan(registry: Registry, options: PlanOptions): Plan {
  const present = options.present ?? [];
  const chosen = new Map<string, Layer>();
  for (const name of present) chosen.set(name, layerNamed(registry, name));
  for (const name of options.requested) {
    const layer = layerNamed(registry, name);
    if (layer.tier === "recipe" && !options.recipes)
      throw new Error(
        `${name} is a recipe: generate the project, then \`bun run add ${name} <dir>\`.`,
      );
    chosen.set(name, layer);
  }
  fill(registry, chosen);
  if (!hasRoot(chosen)) {
    const root = rootOf(registry);
    chosen.set(root.name, root);
  }
  fill(registry, chosen);
  const layers = [...chosen.values()];
  refuseLoneParts(registry, layers, options.requested);
  if (options.allowConflicts !== true) refuseConflicts(layers);
  const all = ordered(layers, present);
  return {
    layers: all,
    apply: all.filter(
      (layer) =>
        !present.includes(layer.name) || options.requested.includes(layer.name),
    ),
  };
}

/**
 * Every anchor an insert of `layers` names must be declared by one of
 * `layers`; returns the inserts that break this.
 */
export function undeclaredInserts(
  layers: readonly Layer[],
): { layer: string; insert: Insert }[] {
  const declared = new Set(layers.flatMap((layer) => layer.anchors));
  return layers.flatMap((layer) =>
    layer.inserts
      .filter((insert) => !declared.has(insert.at))
      .map((insert) => ({ layer: layer.name, insert })),
  );
}
