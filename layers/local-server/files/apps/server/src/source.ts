// Where the server's devices come from: the driver behind the native addon, or
// with `--fake` simulated ones over the addon's checksum, so the Rust core
// runs on that path too.

import type { Driver } from "@__PROJECT__/core/driver";
import type { Env } from "@__PROJECT__/runtime/env";
import { type Source, startFake } from "./fake";

/** The addon `bun run native` builds; both sources need its checksum. */
async function loadAddon(): Promise<Driver> {
  try {
    return await import("@__PROJECT__/native");
  } catch (error) {
    const reason =
      error instanceof Error ? (error.stack ?? error.message) : String(error);
    process.stderr.write(
      `__PROJECT__: the native addon is not built (${reason}); run \`bun run setup\`\n`,
    );
    return process.exit(1);
  }
}

export async function openSource(
  env: Env,
  args: readonly string[] = process.argv,
): Promise<Source> {
  const addon = await loadAddon();
  if (args.includes("--fake")) return startFake(env, addon);
  return { driver: addon, cache: env.__PROJECT_ENV___CACHE, fake: false };
}
