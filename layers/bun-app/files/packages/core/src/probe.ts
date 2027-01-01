// The probe action: reads a device's payload in blocks, as many passes as
// asked, and verifies each pass's CRC-32 (computed by the driver) against
// the checksum the device reports. It streams phases, progress and log lines
// while it works and only reads: a probe never writes to a device.

import type { ActionEvent, DeviceId } from "@__PROJECT__/contract";
import type { Driver, PayloadInfo } from "./driver";

const blockBytes = 16 * 1024;

/** What one running action works with. */
export type RunTools = {
  readonly driver: Driver;
  readonly emit: (event: ActionEvent) => void;
};

/** How an action ended: passed or not, and one line saying why. */
export type Outcome = { ok: boolean; summary: string };

const hex = (value: number) => value.toString(16).padStart(8, "0");

/** One pass over the payload; returns its CRC-32. */
async function readPass(
  { driver, emit }: RunTools,
  device: DeviceId,
  info: PayloadInfo,
  progress: { done: number; total: number },
): Promise<number> {
  let crc = 0;
  for (let offset = 0; offset < info.size; offset += blockBytes) {
    const length = Math.min(blockBytes, info.size - offset);
    // Blocks are read in order: each continues the checksum of the last.
    const block = await driver.readBlock(device, offset, length);
    crc = driver.crc32(block, crc);
    progress.done += length;
    emit({ type: "progress", ...progress });
  }
  return crc;
}

/** Probes `device` with `passes` read passes. */
export async function probe(
  tools: RunTools,
  device: DeviceId,
  passes: number,
): Promise<Outcome> {
  const { driver, emit } = tools;
  emit({ type: "phase", phase: "Connecting" });
  const info = await driver.readInfo(device);
  emit({
    type: "log",
    text: `payload ${info.size} bytes, reported checksum ${hex(info.checksum)}`,
  });
  const progress = { done: 0, total: info.size * passes };
  for (let pass = 1; pass <= passes; pass += 1) {
    emit({ type: "phase", phase: `Reading pass ${pass} of ${passes}` });
    const crc = await readPass(tools, device, info, progress);
    if (crc !== info.checksum)
      return {
        ok: false,
        summary: `pass ${pass}: checksum ${hex(crc)}, device reports ${hex(info.checksum)}`,
      };
    emit({ type: "log", text: `pass ${pass}: checksum ${hex(crc)} matches` });
  }
  return {
    ok: true,
    summary: `${passes} of ${passes} passes over ${info.size} bytes match checksum ${hex(info.checksum)}`,
  };
}
