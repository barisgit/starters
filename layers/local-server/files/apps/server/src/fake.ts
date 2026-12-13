// `--fake`: simulated devices (packages/core fake-devices) behind the native
// seam, over the addon's checksum, with a temp cache for the run log that is
// removed on exit. The real router and actions run on them. With
// __PROJECT_ENV___FAKE_OWNER=<pid> the server ends when that process ends: the
// CLI starts servers detached, so a killed test run cannot leave one behind.

import { realClock } from "@__PROJECT__/core/clock";
import { fakeDevices, simulatedNative } from "@__PROJECT__/core/fake-devices";
import type { NativeApi } from "@__PROJECT__/core/native";
import type { Env } from "@__PROJECT__/runtime/env";
import { isAlive } from "@__PROJECT__/runtime/server-file";
import { tempDir } from "@__PROJECT__/runtime/temp-dirs";

/** The fake native seam and the temp cache its run log goes to. */
export async function startFake(
  env: Env,
  addon: Pick<NativeApi, "crc32">,
): Promise<{ native: NativeApi; cache: string }> {
  const owner = env.__PROJECT_ENV___FAKE_OWNER;
  if (owner !== undefined)
    setInterval(() => {
      if (!isAlive(owner)) process.exit(0);
    }, 1000);
  return {
    native: simulatedNative(fakeDevices(), addon, realClock),
    cache: await tempDir("fake-cache"),
  };
}
