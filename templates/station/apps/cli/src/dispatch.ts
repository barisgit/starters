// Runs one citty command line under the CLI's outcome rules. citty alone
// exits 1 on its own usage errors, prints them as text and accepts unknown
// flags and extra arguments; agents need exit 2 with the JSON error. So this
// finds the command itself, answers --help with citty's usage text, rejects
// what the command does not declare, and maps citty's own errors to USAGE.
import {
  type ArgsDef,
  renderUsage,
  runCommand,
  type SubCommandsDef,
} from "citty";
import { CliError } from "./outcome";

export type Command = Awaited<
  ReturnType<Extract<SubCommandsDef[string], () => unknown>>
>;
type Resolvable<T> = T | Promise<T> | (() => T) | (() => Promise<T>);

/** A command part citty allows to be a value, a promise or a function. */
function resolved<T extends object>(
  value: Resolvable<T> | undefined,
): Promise<T | undefined> {
  return Promise.resolve(typeof value === "function" ? value() : value);
}

/** The command `argv` names, its parent and the arguments left for it. */
async function find(
  root: Command,
  argv: readonly string[],
): Promise<{
  command: Command;
  parent: Command | undefined;
  rest: string[];
  path: string[];
}> {
  let command: Command = root;
  let parent: Command | undefined;
  const path: string[] = [];
  let index = 0;
  for (; index < argv.length; index += 1) {
    const word = argv[index];
    const subCommands = await resolved(command.subCommands);
    if (word === undefined || subCommands === undefined || word.startsWith("-"))
      break;
    const next = subCommands[word];
    if (next === undefined)
      throw new CliError(
        "USAGE",
        `unknown command '${[...path, word].join(" ")}'`,
        {
          hint: `--help lists the commands${path.length > 0 ? ` of ${path.join(" ")}` : ""}`,
        },
      );
    parent = command;
    command = (await resolved(next)) ?? command;
    path.push(word);
  }
  return { command, parent, rest: argv.slice(index), path };
}

/**
 * The flag names `args` declares (aliases and a boolean's `no-` form
 * included), each with whether it takes a value, and how many positionals
 * it takes.
 */
function declared(args: ArgsDef) {
  const flags = new Map<string, boolean>();
  let positionals = 0;
  for (const [name, arg] of Object.entries(args)) {
    if (arg.type === "positional") {
      positionals += 1;
      continue;
    }
    const aliases =
      "alias" in arg && arg.alias !== undefined ? [arg.alias].flat() : [];
    for (const each of [name, ...aliases])
      flags.set(each, arg.type === "string" || arg.type === "enum");
    if (arg.type === "boolean") flags.set(`no-${name}`, false);
  }
  return { flags, positionals };
}

/** How many following words flag `token` takes (0 or 1), or why it is wrong. */
function widthOf(
  flags: ReadonlyMap<string, boolean>,
  token: string,
  hasNext: boolean,
): number | string {
  const [name = "", value] = token.replace(/^--?/, "").split("=", 2);
  const takesValue = flags.get(name);
  if (takesValue === undefined) return `unknown flag ${token.split("=")[0]}`;
  if (!takesValue || value !== undefined) return 0;
  return hasNext ? 1 : `${token} needs a value`;
}

/** Why `rest` does not fit `args`, or null when it does. */
function misfit(args: ArgsDef, rest: readonly string[]): string | null {
  const { flags, positionals } = declared(args);
  // Everything after `--` is a positional.
  const end = rest.includes("--") ? rest.indexOf("--") : rest.length;
  let given = rest.length - Math.min(end + 1, rest.length);
  for (let index = 0; index < end; index += 1) {
    const token = rest[index] ?? "";
    if (!token.startsWith("-") || token === "-") {
      given += 1;
      continue;
    }
    const width = widthOf(flags, token, index + 1 < end);
    if (typeof width === "string") return width;
    index += width;
  }
  if (given <= positionals) return null;
  return given - positionals > 1
    ? "unexpected arguments"
    : "unexpected argument";
}

const wantsHelp = (rest: readonly string[]) => {
  const end = rest.indexOf("--");
  const flags = end === -1 ? rest : rest.slice(0, end);
  return flags.includes("--help") || flags.includes("-h");
};

/** citty's usage text without colours or the padding after each line. */
const plain = (usage: string) =>
  Bun.stripANSI(usage)
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n");

/** What one command line produced: a result to print, or help text. */
export type Dispatched = { result: unknown } | { help: string };

/**
 * Runs the command `argv` names under `root`. Usage problems, citty's own
 * included, throw a USAGE CliError naming the command's --help.
 */
export async function dispatch(
  root: Command,
  argv: readonly string[],
): Promise<Dispatched> {
  const { command, parent, rest, path } = await find(root, argv);
  if (wantsHelp(rest) || argv.length === 0)
    return { help: plain(await renderUsage(command, parent)) };
  const usage = (message: string) =>
    new CliError("USAGE", message, {
      hint: `${[...path, "--help"].join(" ")} shows the usage`,
    });
  if (command.run === undefined)
    throw usage(`name a subcommand of '${path.join(" ") || "the CLI"}'`);
  const problem = misfit((await resolved(command.args)) ?? {}, rest);
  if (problem !== null) throw usage(problem);
  try {
    return await runCommand(command, { rawArgs: [...rest] });
  } catch (error) {
    // citty's CLIError class is not exported; its errors carry this name.
    if (error instanceof Error && error.name === "CLIError")
      throw usage(Bun.stripANSI(error.message));
    throw error;
  }
}
