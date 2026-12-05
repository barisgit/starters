// The CLI's composition root: `bun run cli <command> [flags]`. stricli parses
// the command line against the command tree (commands.ts) into buffered
// streams; the command's outcome (stricli.ts) becomes one JSON object on
// stdout (`logs` prints the log's text lines instead) and the exit code from
// outcome.ts's table. stricli's own help goes to stdout; its refusals, a
// boolean flag given a value, and a command group named without its command
// become USAGE errors. The env is loaded once, on first use, so help works
// with a broken one.
import { type Env, loadEnv } from "@__PROJECT__/runtime/env";
import {
  buildApplication,
  type Command,
  type RouteMap,
  run,
  type StricliProcess,
} from "@stricli/core";
import { root } from "./commands";
import { CliError, errorJson, exits, print, toCliError } from "./outcome";
import { type Context, PROGRAM } from "./stricli";

type Target = Command<Context> | RouteMap<Context>;
const HELP = new Set(["-h", "--help", "-H", "--helpAll", "--help-all"]);

/** The deepest command or group the leading words of `argv` name, and those words. */
function resolve(argv: string[]) {
  let target: Target = root;
  const words: string[] = [];
  for (const word of argv) {
    const next: Target | false | undefined =
      "getRoutingTargetForInput" in target &&
      target.getRoutingTargetForInput(word);
    if (!next) break;
    target = next;
    words.push(word);
  }
  return { target, words };
}

/** A boolean flag given a value (`--fake=0`, `-f=no`), which stricli would parse; undefined when none. */
function booleanWithValue(argv: string[], target: Target) {
  if (!("parameters" in target)) return undefined;
  const { flags = {}, aliases = {} } = target.parameters;
  const alias = (name: string) =>
    Object.entries(aliases).find(([short]) => short === name)?.[1];
  return argv.find((arg) => {
    const name = /^--?([^=]+)=/.exec(arg)?.[1] ?? "";
    return flags[alias(name) ?? name]?.kind === "boolean";
  });
}

/** The env, once; a bad variable is a USAGE error naming it. */
function lazyEnv(): () => Env {
  let env: Env | undefined;
  return () => {
    try {
      env ??= loadEnv();
      return env;
    } catch (error) {
      throw new CliError(
        "USAGE",
        error instanceof Error ? error.message : String(error),
        { hint: "fix or unset the variables named above" },
      );
    }
  };
}

const app = buildApplication(root, {
  name: PROGRAM,
  documentation: { disableAnsiColor: true },
});

/** A command group named alone, or an unknown word: USAGE listing what it takes. */
function noCommand(target: RouteMap<Context>, words: string[], why: string) {
  const help = `${[PROGRAM, ...words].join(" ")} --help`;
  const group = words.length > 0 ? `'${words.join(" ")}'` : PROGRAM;
  const commands = target.getAllEntries().map((entry) => entry.name.original);
  return new CliError(
    "USAGE",
    [why, `${group} takes one of: ${commands.join(", ")}`]
      .filter(Boolean)
      .join("; "),
    {
      hint:
        words.length > 0
          ? help
          : `${help} lists the commands; flags go after the command`,
    },
  );
}

async function main(argv: string[]): Promise<number> {
  const { target, words } = resolve(argv);
  const help = `${[PROGRAM, ...words].join(" ")} --help`;
  const valued = booleanWithValue(argv, target);
  if (valued)
    throw new CliError("USAGE", `${valued}: a boolean flag takes no value`, {
      hint: help,
    });
  const out = { stdout: "", stderr: "" };
  const proc: StricliProcess = {
    stdout: {
      write: (chunk) => {
        out.stdout += chunk;
      },
    },
    stderr: {
      write: (chunk) => {
        out.stderr += chunk;
      },
    },
  };
  const context: Context = { process: proc, env: lazyEnv() };
  const args = argv[0] === "help" ? ["--help"] : argv;
  await run(app, args, {
    process: proc,
    forCommand: () => context,
  });
  if (context.outcome) {
    if ("error" in context.outcome) throw context.outcome.error;
    // `logs` prints its text lines itself.
    if (context.outcome.result !== undefined) print(context.outcome.result);
    return 0;
  }
  if (
    proc.exitCode === 0 &&
    (args.length === 0 || args.some((arg) => HELP.has(arg)))
  ) {
    process.stdout.write(out.stdout);
    return 0;
  }
  // A command's refusal; else no command: an unknown word, or a group named
  // alone, which stricli answers with the group's help and success.
  if ("parameters" in target)
    throw new CliError("USAGE", out.stderr.trim(), { hint: help });
  throw noCommand(target, words, out.stderr.trim());
}

try {
  process.exitCode = await main(process.argv.slice(2));
} catch (error) {
  const failure = toCliError(error);
  print(errorJson(failure));
  process.exitCode = exits[failure.code].exit;
}
