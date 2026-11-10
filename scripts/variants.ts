// Shared by the scripts that generate templates into scratch directories.

import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

export const repoRoot = resolve(import.meta.dir, "..");

/**
 * The project name scratch generations use. It must not occur in any
 * template, so a lockfile can be mapped back to the placeholder.
 */
export const probeName = "starterprobe";

/** Runs a command with inherited output; false when it fails. */
export async function step(command: string[], cwd: string): Promise<boolean> {
  console.log(`$ ${command.join(" ")}`);
  const child = Bun.spawn(command, {
    cwd,
    stdout: "inherit",
    stderr: "inherit",
  });
  return (await child.exited) === 0;
}

/** Generates a variant into a new scratch directory and returns the project path. */
export async function generateScratch(
  template: string,
  flags: readonly string[],
): Promise<string | null> {
  const project = join(await mkdtemp(join(tmpdir(), "starters-")), probeName);
  const generated = await step(
    [
      "bun",
      "src/cli.ts",
      template,
      project,
      ...flags.map((flag) => `--${flag}`),
    ],
    repoRoot,
  );
  return generated ? project : null;
}
