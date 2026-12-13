import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { anchorsIn } from "../src/anchors";
import { defaultLayersRoot } from "../src/commands";
import {
  type Layer,
  loadRegistry,
  parseLayer,
  plan,
  type Registry,
  undeclaredInserts,
} from "../src/layers";

function layer(
  name: string,
  fields: Partial<Pick<Layer, "tier" | "provides" | "requires">> = {},
): Layer {
  return parseLayer(
    {
      name,
      tier: fields.tier ?? "supported",
      provides: fields.provides ?? [name],
      requires: fields.requires ?? ["root"],
    },
    name,
    `/layers/${name}`,
    name,
  );
}

function registryOf(...layers: Layer[]): Registry {
  return new Map(layers.map((entry) => [entry.name, entry]));
}

const sample = registryOf(
  layer("base", { provides: ["base"], requires: [] }),
  layer("mono", { provides: ["root"], requires: ["base"] }),
  layer("ui"),
  layer("db", { provides: ["backend", "db"], requires: ["root", "ui"] }),
  layer("rpc", { provides: ["backend", "rpc"], requires: ["root", "ui"] }),
  layer("tool", { provides: ["tool"], requires: ["rpc"] }),
  layer("lang", { tier: "recipe", requires: ["db"] }),
);
const names = (layers: readonly Layer[]) => layers.map((entry) => entry.name);

describe("plan", () => {
  test("fills the root and every missing requirement, providers first", () => {
    expect(
      names(plan(sample, { requested: ["tool"], recipes: false }).layers),
    ).toEqual(["base", "mono", "ui", "rpc", "tool"]);
    expect(
      names(plan(sample, { requested: [], recipes: false }).layers),
    ).toEqual(["base", "mono"]);
  });

  test("refuses two layers providing one capability", () => {
    expect(() =>
      plan(sample, { requested: ["db", "rpc"], recipes: false }),
    ).toThrow('db and rpc both provide "backend"');
  });

  test("new refuses recipes; add takes them", () => {
    expect(() => plan(sample, { requested: ["lang"], recipes: false })).toThrow(
      "is a recipe",
    );
    const added = plan(sample, {
      present: ["base", "mono", "ui"],
      requested: ["lang"],
      recipes: true,
    });
    expect(names(added.layers)).toEqual(["base", "mono", "ui", "db", "lang"]);
    expect(names(added.apply)).toEqual(["db", "lang"]);
  });

  test("a part comes only with a layer that requires it", () => {
    const shared = registryOf(
      layer("base", { provides: ["root"], requires: [] }),
      layer("screens", { tier: "part", requires: ["root"] }),
      layer("app", { requires: ["root", "screens"] }),
    );
    expect(
      names(plan(shared, { requested: ["app"], recipes: false }).layers),
    ).toEqual(["base", "screens", "app"]);
    expect(() =>
      plan(shared, { requested: ["screens"], recipes: false }),
    ).toThrow("screens is part of app; ask for one of those.");
  });

  test("a layer needing a particular root brings it; the default root otherwise", () => {
    const roots = registryOf(
      layer("base", { provides: ["base"], requires: [] }),
      layer("turbo", { provides: ["root", "turbo"], requires: ["base"] }),
      layer("moon", { provides: ["root", "moon"], requires: ["base"] }),
      layer("page", { requires: ["root"] }),
      layer("crate", { provides: ["library"], requires: ["moon"] }),
      layer("app", { provides: ["cli"], requires: ["turbo"] }),
      layer("tool", { provides: ["cli"], requires: ["moon", "library"] }),
    );
    const resolve = (requested: string[]) =>
      names(plan(roots, { requested, recipes: false }).layers);
    expect(resolve([])).toEqual(["base", "turbo"]);
    expect(resolve(["page"])).toEqual(["base", "turbo", "page"]);
    expect(resolve(["tool"])).toEqual(["base", "moon", "crate", "tool"]);
    expect(resolve(["moon", "page"])).toEqual(["base", "moon", "page"]);
    expect(() => resolve(["app", "tool"])).toThrow(
      'app and tool both provide "cli"',
    );
    expect(() => resolve(["page", "crate", "turbo"])).toThrow(
      'turbo and moon both provide "root"',
    );
  });

  test("a requirement no supported layer provides, or two do, is an error", () => {
    const lonely = registryOf(
      layer("base", { provides: ["root"], requires: [] }),
      layer("x", { requires: ["nothing"] }),
      layer("y", { tier: "recipe", provides: ["nothing"] }),
    );
    expect(() => plan(lonely, { requested: ["x"], recipes: false })).toThrow(
      'x requires "nothing", which no supported layer or part provides',
    );
    const twoRoots = registryOf(
      layer("a", { provides: ["root"], requires: [] }),
      layer("b", { provides: ["root"], requires: [] }),
    );
    expect(() => plan(twoRoots, { requested: [], recipes: false })).toThrow(
      "choose one of a, b",
    );
  });
});

test("of two providers, the one that fits the root fills a requirement", () => {
  const glue = registryOf(
    layer("base", { provides: ["base"], requires: [] }),
    layer("turbo", { provides: ["root", "turbo", "ws"], requires: ["base"] }),
    layer("moon", { provides: ["root", "moon"], requires: ["base"] }),
    layer("glue", { tier: "part", provides: ["ws"], requires: ["moon"] }),
    layer("kit", { requires: ["root", "ws"] }),
    layer("service", { requires: ["moon", "kit"] }),
  );
  const resolve = (requested: string[]) =>
    names(plan(glue, { requested, recipes: false }).layers);
  expect(resolve(["kit"])).toEqual(["base", "turbo", "kit"]);
  expect(resolve(["moon", "kit"])).toEqual(["base", "moon", "glue", "kit"]);
  expect(resolve(["service"])).toEqual([
    "base",
    "moon",
    "glue",
    "kit",
    "service",
  ]);
});

test("an insert into an anchor no layer of the set declares is found", () => {
  const writer = parseLayer(
    {
      name: "w",
      tier: "supported",
      provides: ["w"],
      requires: [],
      inserts: [{ file: "a.ts", at: "missing", text: "x" }],
    },
    "w",
    "/w",
    "w",
  );
  expect(undeclaredInserts([writer])).toEqual([
    { layer: "w", insert: { file: "a.ts", at: "missing", text: "x\n" } },
  ]);
});

describe("the layers in this repository", async () => {
  const registry = await loadRegistry(defaultLayersRoot);
  const layers = [...registry.values()];

  test.each(layers.map((entry) => [entry.name, entry] as const))(
    "%s declares the anchors its files hold, and JSON files hold none",
    async (_name, entry) => {
      const found: string[] = [];
      for (const path of new Bun.Glob("**").scanSync({
        cwd: join(entry.dir, "files"),
        dot: true,
      })) {
        const declared = anchorsIn(
          await Bun.file(join(entry.dir, "files", path)).text(),
        );
        if (path.endsWith(".json")) expect(declared).toEqual([]);
        found.push(...declared);
      }
      expect(found.sort()).toEqual([...entry.anchors].sort());
    },
  );

  test.each(layers.map((entry) => [entry.name, entry] as const))(
    "%s inserts only into anchors its requirements declare, and has a guide and apply steps",
    async (_name, entry) => {
      const closure = plan(registry, {
        // As present, so a part plans without a layer requiring it.
        present: [entry.name],
        requested: [],
        recipes: true,
      }).layers;
      expect(undeclaredInserts(closure)).toEqual([]);
      expect(entry.title).not.toBe("");
      expect(await Bun.file(join(entry.dir, "APPLY.md")).exists()).toBe(true);
    },
  );

  test("each root names the commands that install and check its projects", () => {
    const roots = layers.filter((entry) => entry.provides.includes("root"));
    expect(roots.map((entry) => entry.name).sort()).toEqual(["moon", "turbo"]);
    for (const root of roots) expect(root.check.length).toBeGreaterThan(0);
  });

  test.each(layers.map((entry) => [entry.name, entry] as const))(
    "%s replaces only files it has and a layer it requires writes",
    async (_name, entry) => {
      const required = plan(registry, {
        // As present, so a part plans without a layer requiring it.
        present: [entry.name],
        requested: [],
        recipes: true,
      }).layers.filter((other) => other !== entry);
      for (const path of entry.replaces) {
        const has = (owner: Layer) =>
          Bun.file(join(owner.dir, "files", path)).exists();
        expect(await has(entry)).toBe(true);
        const writers = await Promise.all(required.map(has));
        expect(writers.includes(true), path).toBe(true);
      }
    },
  );
});

/** Each `name@version` a manifest pins, workspace links left out. */
function pinsOf(manifest: unknown): string[] {
  if (typeof manifest !== "object" || manifest === null) return [];
  return ["dependencies", "devDependencies", "peerDependencies"].flatMap(
    (field) => {
      const deps: unknown = Reflect.get(manifest, field);
      if (typeof deps !== "object" || deps === null) return [];
      return Object.entries(deps).flatMap(([name, version]) =>
        typeof version === "string" && !version.startsWith("workspace:")
          ? [`${name}@${version}`]
          : [],
      );
    },
  );
}

test("every package has one version across the layers", async () => {
  const pins = new Map<string, Set<string>>();
  const glob = new Bun.Glob("*/files/**/package{,.merge}.json");
  for await (const path of glob.scan({ cwd: defaultLayersRoot, dot: true }))
    for (const pin of pinsOf(
      await Bun.file(join(defaultLayersRoot, path)).json(),
    )) {
      const at = pin.lastIndexOf("@");
      const name = pin.slice(0, at);
      pins.set(name, (pins.get(name) ?? new Set()).add(pin.slice(at + 1)));
    }
  const split = [...pins].filter(([, versions]) => versions.size > 1);
  expect(
    split.map(([name, versions]) => `${name}: ${[...versions].join(", ")}`),
  ).toEqual([]);
});

// TypeScript 7 only: a package that needs an older compiler, pinned or
// pulled in by a dependency, does not ship. Bun's lockfile names each
// resolved package `typescript@<version>`.
test("no layer pins or locks a TypeScript older than 7", async () => {
  const older = /^\D*[0-6]\./;
  const found: string[] = [];
  const manifests = new Bun.Glob("*/files/**/package{,.merge}.json");
  for await (const path of manifests.scan({
    cwd: defaultLayersRoot,
    dot: true,
  }))
    for (const pin of pinsOf(
      await Bun.file(join(defaultLayersRoot, path)).json(),
    ))
      if (pin.startsWith("typescript@") && older.test(pin.slice(11)))
        found.push(`${path}: ${pin}`);
  const locks = new Bun.Glob("**/bun.lock");
  for await (const path of locks.scan({ cwd: defaultLayersRoot, dot: true }))
    for (const [pin] of (
      await Bun.file(join(defaultLayersRoot, path)).text()
    ).matchAll(/"typescript@[^"]*"/g))
      if (older.test(pin.slice(12))) found.push(`${path}: ${pin}`);
  expect(found).toEqual([]);
});

test("a recipe built on turbo is refused on a moon project", async () => {
  const registry = await loadRegistry(defaultLayersRoot);
  const moonWeb = plan(registry, {
    requested: ["moon", "web"],
    recipes: false,
  }).layers;
  expect(() =>
    plan(registry, {
      present: names(moonWeb),
      requested: ["storybook"],
      recipes: true,
    }),
  ).toThrow('moon and turbo both provide "root"');
});
