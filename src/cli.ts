#!/usr/bin/env bun
// `new <dir> [--layers a,b] [--name <name>]` and `add <layer>
// [<project-dir>]`: argument parsing and output around src/commands.ts. Runs
// as `bun run new` in a checkout and as the package's bin through bunx.

import { basename, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import type { Gap } from "./apply";
import { addLayer, createProject, defaultLayersRoot } from "./commands";
import { loadRegistry } from "./layers";

async function usage(): Promise<string> {
  const registry = await loadRegistry(defaultLayersRoot);
  const rows = [...registry.values()].map((layer) => {
    const requires =
      layer.requires.length > 0
        ? `; requires ${layer.requires.join(", ")}`
        : "";
    return `  ${layer.name.padEnd(16)}${layer.tier.padEnd(11)}${layer.title} (provides ${layer.provides.join(", ")}${requires})`;
  });
  return [
    "Usage:",
    "  bunx github:barisgit/starters new <dir> [--layers a,b,...] [--name <name>]",
    "  bunx github:barisgit/starters add <layer> [<project-dir>]",
    "In a checkout of the generator: bun run new, bun run add.",
    "",
    "new generates a project from supported layers into <dir>, which must not",
    "exist or be empty; the name defaults to the directory's name. A missing",
    "required capability is filled by the supported layer providing it; the",
    "root is turbo unless a layer needs another (moon for the rust layers).",
    "add applies a layer (a recipe or a supported one) to a generated project,",
    "the current directory by default, without overwriting its files.",
    "",
    "Layers:",
    ...rows,
  ].join("\n");
}

async function fail(message: string): Promise<never> {
  console.error(`${message}\n\n${await usage()}`);
  process.exit(2);
}

function parse(argv: string[]) {
  try {
    return parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        layers: { type: "string" },
        name: { type: "string" },
        help: { type: "boolean", short: "h" },
      },
    });
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

async function runNew(positionals: string[], layers?: string, name?: string) {
  const [dir, ...extra] = positionals;
  if (dir === undefined || extra.length > 0)
    await fail("Give exactly one target directory.");
  const target = resolve(dir ?? "");
  const requested = (layers ?? "")
    .split(",")
    .map((layer) => layer.trim())
    .filter((layer) => layer !== "");
  const resolved = await createProject({
    target,
    name: name ?? basename(target),
    layers: requested,
  });
  console.log(
    `Generated ${resolved.layers.map((layer) => layer.name).join(", ")} in ${target}.\nNext: cd ${target}, then follow README.md.`,
  );
}

function describeGap(gap: Gap): string {
  const where = gap.anchor === undefined ? "" : ` (starters:${gap.anchor})`;
  switch (gap.problem) {
    case "exists":
      return `${gap.path}: exists, not overwritten; the layer's version is ${gap.source ?? ""}`;
    case "no-merge-target":
      return `${gap.path}: missing, so its merge file was not applied`;
    case "differs":
      return `${gap.path}: kept the project's ${gap.key ?? ""}; the layer has ${JSON.stringify(gap.value)}`;
    case "not-plain-json":
      return `${gap.path}: not plain JSON, so its merge file was not applied`;
    case "no-file":
      return `${gap.path}: missing, so nothing was inserted${where}`;
    case "no-anchor":
      return `${gap.path}: no anchor${where}, so nothing was inserted`;
  }
}

async function runAdd(positionals: string[]) {
  const [layer, dir, ...extra] = positionals;
  if (layer === undefined || extra.length > 0)
    await fail("Give one layer and at most one project directory.");
  const root = resolve(dir ?? ".");
  const result = await addLayer({ root, layer: layer ?? "" });
  const applied = result.plan.apply.map((entry) => entry.name);
  console.log(`Applied ${applied.join(", ")} to ${root}.`);
  for (const entry of result.plan.apply) {
    const gaps = result.gaps.filter((gap) => gap.layer === entry.name);
    if (gaps.length === 0) continue;
    const apply = await Bun.file(join(entry.dir, "APPLY.md")).text();
    console.log(
      `\n${entry.name} is not fully applied:\n${gaps.map((gap) => `  ${describeGap(gap)}`).join("\n")}\nFinish it by hand with ${join(entry.dir, "APPLY.md")}:\n\n${apply}`,
    );
  }
  console.log("Next: install and run the checks as README.md says.");
}

const [command, ...rest] = Bun.argv.slice(2);
const help = command === undefined || command === "--help" || command === "-h";
const parsed = parse(rest);
if (typeof parsed === "string") await fail(parsed);
else if (help || parsed.values.help === true) console.log(await usage());
else
  try {
    if (command === "new")
      await runNew(
        parsed.positionals,
        parsed.values.layers,
        parsed.values.name,
      );
    else if (command === "add") await runAdd(parsed.positionals);
    else await fail(`Unknown command "${command}".`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
