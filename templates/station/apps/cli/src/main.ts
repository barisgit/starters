// The CLI's composition root: `bun run cli <command> [flags]`. Builds the
// command tree with the env (loaded once, on first use), runs the command
// line and prints its one JSON object or its failure; the exit code comes
// from outcome.ts's table.
import { loadEnv } from "@__PROJECT__/runtime/env";
import { cli, exitTable } from "./commands";
import type { CliContext } from "./context";
import { type Dispatched, dispatch } from "./dispatch";
import { CliError, errorJson, exits, print, toCliError } from "./outcome";

/** The env, once; a bad variable is a USAGE error naming it. */
function lazyEnv(): CliContext["env"] {
  let env: ReturnType<typeof loadEnv> | undefined;
  return () => {
    try {
      env ??= loadEnv();
      return env;
    } catch (error) {
      throw new CliError(
        "USAGE",
        error instanceof Error ? error.message : String(error),
        {
          hint: "fix or unset the variables named above",
        },
      );
    }
  };
}

function show(outcome: Dispatched, words: readonly string[]) {
  if ("help" in outcome) {
    const top = words.every((word) => word.startsWith("-"));
    const help = top
      ? `${outcome.help}\n\nEXIT CODES\n\n${exitTable}\n`
      : outcome.help;
    process.stdout.write(`${help}\n`);
  } else if (outcome.result !== undefined) print(outcome.result);
}

const argv = process.argv.slice(2);
try {
  show(await dispatch(cli({ env: lazyEnv() }), argv), argv);
  process.exitCode = 0;
} catch (error) {
  const failure = toCliError(error);
  print(errorJson(failure));
  process.exitCode = exits[failure.code].exit;
}
