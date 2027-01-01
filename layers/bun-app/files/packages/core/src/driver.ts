// The driver seam: everything the core asks of devices. Nothing here loads a
// driver; the server picks one (apps/server/src/source.ts) and the tests pass
// simulated devices (fake-devices.ts). Do not add another fake path.

/** A device the driver found. */
export type DeviceInfo = {
  /** Stable while the device stays attached, e.g. "dev-1". */
  readonly id: string;
  readonly label: string;
};

/** What a device reports about its payload before it is read. */
export type PayloadInfo = {
  /** Length in bytes. */
  readonly size: number;
  /** The CRC-32 the device claims its payload has. */
  readonly checksum: number;
};

export type Driver = {
  /** The devices attached now. */
  listDevices: () => DeviceInfo[];
  readInfo: (id: string) => Promise<PayloadInfo>;
  /** `length` bytes of device `id`'s payload from `offset`. */
  readBlock: (id: string, offset: number, length: number) => Promise<Buffer>;
  /** CRC-32 of `data`, continuing from `seed` (none starts one). */
  crc32: (data: Buffer, seed?: number) => number;
};
