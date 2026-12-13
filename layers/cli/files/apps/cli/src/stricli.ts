// The glue between stricli and the CLI's outcome: the command context that
// carries a command's JSON or failure back to main.ts (stricli functions
// return only void or an Error), `act` that fills it, the flag builders
// (`value` checks a flag's text with a contract schema through `zparse`,
// `toggle`), the flag every command takes, and each command's help.
import type { Env } from "@__PROJECT__/runtime/env";
import type { CommandContext, FlagParametersForType } from "@stricli/core";
import type { z } from "zod";

/** How the help writes a command line. */
export const PROGRAM = "bun run cli";

export interface Context extends CommandContext {
  /** The env main.ts loads on first use, so help works with a bad one. */
  readonly env: () => Env;
  /** What the command resolved: JSON to print (undefined when it printed itself) or its failure. */
  outcome?: { result: unknown } | { error: unknown };
}

/** A flag parser from `schema`; its issues become stricli's parse error, so USAGE. */
const zparse =
  <S extends z.ZodType>(schema: S) =>
  (input: string): z.output<S> => {
    const parsed = schema.safeParse(input);
    if (parsed.success) return parsed.data;
    throw new Error(
      parsed.error.issues.map((issue) => issue.message).join("; "),
    );
  };

/** A flag taking a value, which `schema` checks; shown in help as `--name <placeholder>`. */
export const value = <S extends z.ZodType>(
  placeholder: string,
  schema: S,
  brief: string,
) => ({ kind: "parsed", placeholder, brief, parse: zparse(schema) }) as const;

/** A boolean flag, off unless given; `--no-<name>` is refused. */
export const toggle = (brief: string) =>
  ({ kind: "boolean", default: false, withNegated: false, brief }) as const;

/** The flags every command takes. */
export interface Global {
  fake: boolean;
}

export const GLOBAL: FlagParametersForType<Global, Context> = {
  fake: toggle(
    "Use, or start, the fake server (simulated devices); refused while a real one runs",
  ),
};

/** GLOBAL for a command that reads the cache only, so the mode makes no difference. */
export const GLOBAL_NO_MODE: FlagParametersForType<Global, Context> = {
  fake: toggle(
    "Accepted so every command takes it; no effect here (one cache serves both modes)",
  ),
};

/** A stricli command function from `handler`, which gets its flags and the env and returns the JSON. */
export function act<F extends Global>(
  handler: (flags: F & { env: Env }) => Promise<unknown>,
) {
  return async function (this: Context, flags: F): Promise<void> {
    try {
      this.outcome = { result: await handler({ ...flags, env: this.env() }) };
    } catch (error) {
      this.outcome = { error };
    }
  };
}

/**
 * A command's help: `brief` lists it in its group; its own help shows
 * `brief`, `about` and `examples` (flags after `bun run cli <command>`) below
 * stricli's usage line.
 */
export const docs = (
  command: string,
  brief: string,
  about: string,
  examples: string[],
) => ({
  brief,
  fullDescription: [
    `${brief}.`,
    ...(about ? ["", about] : []),
    "",
    "Examples:",
    ...examples.map((example) =>
      `  ${PROGRAM} ${command} ${example}`.trimEnd(),
    ),
  ].join("\n"),
});
