// Shared by the scripts that generate projects into scratch directories.

import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

export const repoRoot = resolve(import.meta.dir, "..");

/**
 * The project name scratch generations use. It must not occur in any
 * layer, so a lockfile can be mapped back to the placeholder.
 */
export const probeName = "starterprobe";

/** A new, empty scratch project path. */
export async function scratchProject(): Promise<string> {
  return join(await mkdtemp(join(tmpdir(), "starters-")), probeName);
}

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

/** Generates `layers` with `bun run new` into a scratch directory. */
export async function generateScratch(
  layers: readonly string[],
): Promise<string | null> {
  const project = await scratchProject();
  const generated = await step(
    ["bun", "src/cli.ts", "new", project, `--layers=${layers.join(",")}`],
    repoRoot,
  );
  return generated ? project : null;
}
