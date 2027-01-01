// Simulated devices (packages/core fake-devices) as the server's source, with
// a temp cache for the run log that is removed on exit. The real router and
// actions run on them. With __PROJECT_ENV___FAKE_OWNER=<pid> the server ends
// when that process ends, so a killed test run cannot leave one behind.

import { realClock } from "@__PROJECT__/core/clock";
import type { Driver } from "@__PROJECT__/core/driver";
import { fakeDevices, simulatedDriver } from "@__PROJECT__/core/fake-devices";
import type { Env } from "@__PROJECT__/runtime/env";
import { isAlive } from "@__PROJECT__/runtime/server-file";
import { tempDir } from "@__PROJECT__/runtime/temp-dirs";

/** Where the server's devices come from. */
export type Source = {
  readonly driver: Driver;
  /** The run log's directory. */
  readonly cache: string;
  /** Whether the devices are simulated. */
  readonly fake: boolean;
};

/** The simulated devices over `checksum`, and the temp cache of their run log. */
export async function startFake(
  env: Env,
  checksum: Pick<Driver, "crc32">,
): Promise<Source> {
  const owner = env.__PROJECT_ENV___FAKE_OWNER;
  if (owner !== undefined)
    setInterval(() => {
      if (!isAlive(owner)) process.exit(0);
    }, 1000);
  return {
    driver: simulatedDriver(fakeDevices(), checksum, realClock),
    cache: await tempDir("fake-cache"),
    fake: true,
  };
}
