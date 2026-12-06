// `bun run new <template> <target-dir> [--name <name>] [--<flag>...]`
// The composition root of the generator: it resolves paths and arguments,
// generates the project, initialises its Git repository, formats and sorts
// the imports of the files the generator rewrote (JSON merges and the
// substituted name change line lengths and import order), and prunes the
// template's lockfile to the flags turned on.

import { basename, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { generate } from "./generate";
import {
  isTemplateId,
  layersOf,
  type TemplateDefinition,
  templates,
} from "./templates";

const repoRoot = resolve(import.meta.dir, "..");
const layersRoot = join(repoRoot, "templates");

function usage(): string {
  const lines = [
    "Usage: bun run new <template> <target-dir> [--name <name>] [--<flag>...]",
    "",
    "Generates a project into <target-dir>, which must not exist or be empty.",
    "The name defaults to the target directory's name.",
    "",
    "Templates:",
  ];
  for (const [id, template] of Object.entries(templates)) {
    lines.push(`  ${id}  ${template.summary}`);
    for (const [flag, definition] of Object.entries(template.flags))
      lines.push(`    --${flag}  ${definition.summary}`);
  }
  return lines.join("\n");
}

function fail(message: string): never {
  console.error(`${message}\n\n${usage()}`);
  process.exit(2);
}

function parse(argv: string[]): {
  id: string;
  template: TemplateDefinition;
  target: string;
  name: string;
  flags: string[];
} {
  const id = argv[0];
  if (id === undefined || id === "--help" || id === "-h") {
    console.log(usage());
    process.exit(0);
  }
  if (!isTemplateId(id)) fail(`Unknown template "${id}".`);
  const template: TemplateDefinition = templates[id];
  const flagOptions = Object.fromEntries(
    Object.keys(template.flags).map((flag) => [
      flag,
      { type: "boolean" as const },
    ]),
  );
  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs({
      args: argv.slice(1),
      allowPositionals: true,
      options: { name: { type: "string" }, ...flagOptions },
    });
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error));
  }
  const [targetArg, ...extra] = parsed.positionals;
  if (targetArg === undefined || extra.length > 0)
    fail("Give exactly one target directory.");
  const target = resolve(targetArg);
  const { name: nameValue, ...flagValues } = parsed.values;
  const name = typeof nameValue === "string" ? nameValue : basename(target);
  const flags = Object.keys(flagValues).filter(
    (flag) => flagValues[flag] === true,
  );
  return { id, template, target, name, flags };
}

async function run(command: string[], cwd: string): Promise<void> {
  const child = Bun.spawn(command, { cwd, stdout: "ignore", stderr: "pipe" });
  const code = await child.exited;
  if (code !== 0)
    throw new Error(
      `${command.join(" ")} failed in ${cwd}:\n${await child.stderr.text()}`,
    );
}

const { id, template, target, name, flags } = parse(Bun.argv.slice(2));
try {
  const result = await generate({
    layersRoot,
    layers: layersOf(template, flags),
    name,
    target,
  });
  await run(["git", "init", "--quiet", "-b", "main"], target);
  if (result.reformat.length > 0)
    await run(
      [
        join(repoRoot, "node_modules/.bin/biome"),
        "check",
        "--write",
        "--linter-enabled=false",
        "--files-ignore-unknown=true",
        "--no-errors-on-unmatched",
        ...result.reformat,
      ],
      target,
    );
  // A template's bun.lock covers every flag. With some flags off, Bun drops
  // what the project does not use, resolving the rest from the lockfile, so
  // the project passes `bun install --frozen-lockfile`.
  const flagsOff = Object.keys(template.flags).filter(
    (flag) => !flags.includes(flag),
  );
  if (
    flagsOff.length > 0 &&
    (await Bun.file(join(target, "bun.lock")).exists())
  )
    await run([process.execPath, "install", "--lockfile-only"], target);
  const flagText = flags.length === 0 ? "" : ` (${flags.join(", ")})`;
  console.log(
    `Generated ${id}${flagText} as "${name}" in ${target}: ${result.files.length} files.\nNext: cd ${target} && bun install, then follow README.md.`,
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
