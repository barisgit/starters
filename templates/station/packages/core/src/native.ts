// The native seam: everything the core asks of devices, typed by the addon
// packages/native generates. Nothing here loads the addon. The server passes
// the addon itself (the driver's devices); `--fake` and the tests pass
// simulated devices over the addon's checksum (fake-devices.ts). Do not add
// another fake path.

import type * as Addon from "@__PROJECT__/native";

export type { DeviceInfo, PayloadInfo } from "@__PROJECT__/native";

export type NativeApi = Pick<
  typeof Addon,
  "listDevices" | "readInfo" | "readBlock" | "crc32"
>;
