// Simulated devices for `--fake` and the tests: each has a deterministic
// payload read in timed blocks and reports that payload's CRC-32, except one
// whose report is wrong, so a probe can fail. The checksum itself stays the
// addon's, so the Rust core runs on the fake path too.

import type { Clock } from "./clock";
import type { NativeApi } from "./native";

export type FakeDevice = {
  readonly id: string;
  readonly label: string;
  /** Payload length in bytes. */
  readonly size: number;
  /** How long one read takes. */
  readonly delayMs: number;
  /** Reports a checksum its payload does not have. */
  readonly corrupt?: boolean;
};

const kib = 1024;

/** The default fake set: two healthy devices and one with a corrupt payload. */
export function fakeDevices(): FakeDevice[] {
  return [
    { id: "dev-1", label: "Healthy", size: 256 * kib, delayMs: 40 },
    { id: "dev-2", label: "Healthy, slow link", size: 256 * kib, delayMs: 120 },
    {
      id: "dev-3",
      label: "Corrupt payload",
      size: 128 * kib,
      delayMs: 40,
      corrupt: true,
    },
  ];
}

/** A payload that differs per device and never changes between reads. */
function payloadOf(device: FakeDevice): Buffer {
  const seed = [...device.id].reduce(
    (sum, char) => sum + char.charCodeAt(0),
    0,
  );
  return Buffer.from(
    Array.from({ length: device.size }, (_, i) => (i * 31 + seed) % 256),
  );
}

/** `devices` behind the native seam, with `crc32` from the addon. */
export function simulatedNative(
  devices: readonly FakeDevice[],
  { crc32 }: Pick<NativeApi, "crc32">,
  clock: Clock,
): NativeApi {
  const payloads = new Map(
    devices.map((device) => [device.id, payloadOf(device)]),
  );
  const find = (id: string) => {
    const device = devices.find((each) => each.id === id);
    const payload = payloads.get(id);
    if (device === undefined || payload === undefined)
      throw new Error(`device ${id} is not attached`);
    return { device, payload };
  };
  return {
    crc32,
    listDevices: () => devices.map(({ id, label }) => ({ id, label })),
    readInfo: async (id) => {
      const { device, payload } = find(id);
      await clock.sleep(device.delayMs);
      const checksum = crc32(payload);
      return {
        size: payload.length,
        checksum: device.corrupt === true ? (checksum ^ 0xff) >>> 0 : checksum,
      };
    },
    readBlock: async (id, offset, length) => {
      const { device, payload } = find(id);
      await clock.sleep(device.delayMs);
      return payload.subarray(offset, offset + length);
    },
  };
}
