// The environment, read once: every __PROJECT_ENV___* variable the server and
// the CLI take, with its type and default in one schema. `loadEnv` is pure (it
// reads only its input), so each entry point calls it once at startup and
// passes the result down, and tests pass plain objects. Bun loads `.env`
// itself, so there is no dotenv here.

import { join, resolve } from "node:path";
import { z } from "zod";

/** The repository root; the default cache is inside it (one per checkout). */
const repoRoot = resolve(import.meta.dir, "../../..");

/** 1/true on, 0/false/"" off (any case); anything else is an error. */
const Flag = z.stringbool({
  truthy: ["1", "true"],
  falsy: ["0", "false", ""],
  error: "expected 1, true, 0, false or empty",
});

/** Decimal digits as a number; an empty or other value is an error, never 0. */
const Digits = z
  .string()
  .regex(/^\d{1,9}$/, "expected a whole number")
  .transform(Number);

export const EnvSchema = z.object({
  /** The server's port on 127.0.0.1; 0 picks a free one. */
  __PROJECT_ENV___PORT: Digits.pipe(
    z.number().max(65_535, "expected a port 0..65535"),
  ).default(8089),
  /** The server file, the server log and the run log. */
  __PROJECT_ENV___CACHE: z
    .string()
    .min(1)
    .default(join(repoRoot, ".cache", "__PROJECT__")),
  /** Adds trace lines (each action's phases) to stderr and the server log. */
  __PROJECT_ENV___TRACE: Flag.default(false),
  /** `--fake` only: end the server when this process ends (the CLI tests). */
  __PROJECT_ENV___FAKE_OWNER: Digits.pipe(
    z.number().positive("expected a pid"),
  ).optional(),
  /** "production" turns off Bun's development mode for the page. */
  NODE_ENV: z.string().optional(),
});

export type Env = z.infer<typeof EnvSchema>;

/** `input` (default Bun.env) as the typed environment; one error names every bad key. */
export function loadEnv(
  input: Record<string, string | undefined> = Bun.env,
): Env {
  const parsed = EnvSchema.safeParse(input);
  if (parsed.success) return parsed.data;
  const lines = parsed.error.issues.map(
    (issue) =>
      `  ${issue.path.join(".")}=${JSON.stringify(input[String(issue.path[0])])}: ${issue.message}`,
  );
  throw new Error(`__PROJECT__: invalid environment\n${lines.join("\n")}`);
}
