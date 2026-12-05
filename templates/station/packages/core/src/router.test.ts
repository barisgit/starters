// The router over simulated devices on a virtual clock, with the real addon's
// checksum: listing, a passing and a failing probe with its events and run
// log line, one action per device (BUSY), following a run, and the guards.

import { afterAll, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { call } from "@orpc/server";
import { type ActionEvent, CONTRACT_VERSION, DeviceId } from "@__PROJECT__/contract";
import * as addon from "@__PROJECT__/native";
import { openServerLog, serverLogPath } from "@__PROJECT__/runtime/server-log";
import { removeTempDirs, tempDir } from "@__PROJECT__/runtime/temp-dirs";
import { virtualClock } from "./clock";
import { Devices } from "./devices";
import { fakeDevices, simulatedNative } from "./fake-devices";
import { type CoreContext, router } from "./router";
import { runLogPath } from "./run-log";

afterAll(removeTempDirs);

async function context(
  version = String(CONTRACT_VERSION),
): Promise<CoreContext> {
  const clock = virtualClock();
  const cache = await tempDir("router-test");
  return {
    contract: version,
    cache,
    log: openServerLog({ path: serverLogPath(cache) }),
    devices: new Devices({
      native: simulatedNative(fakeDevices(), addon, clock),
      clock,
    }),
  };
}

const probe = (device: string, passes = 1) => ({
  device: DeviceId.parse(device),
  action: { action: "probe" as const, passes },
  heldBy: "test",
});

async function collect(
  events: AsyncIterable<ActionEvent>,
): Promise<ActionEvent[]> {
  const all: ActionEvent[] = [];
  for await (const event of events) all.push(event);
  return all;
}

test("devices are listed free and without a result", async () => {
  const devices = await call(router.devices.list, undefined, {
    context: await context(),
  });
  expect(
    devices.map(({ id, run, last }) => ({ id: String(id), run, last })),
  ).toEqual([
    { id: "dev-1", run: null, last: null },
    { id: "dev-2", run: null, last: null },
    { id: "dev-3", run: null, last: null },
  ]);
});

test("a probe streams phases and progress, passes, and is logged", async () => {
  const ctx = await context();
  const events = await collect(
    await call(router.devices.run, probe("dev-1", 2), { context: ctx }),
  );
  const phases = events.flatMap((e) => (e.type === "phase" ? [e.phase] : []));
  expect(phases).toEqual([
    "Connecting",
    "Reading pass 1 of 2",
    "Reading pass 2 of 2",
  ]);
  const progress = events.filter((e) => e.type === "progress");
  expect(progress.at(-1)).toEqual({
    type: "progress",
    done: 2 * 256 * 1024,
    total: 2 * 256 * 1024,
  });
  const done = events.at(-1);
  expect(done).toMatchObject({ type: "done", result: { ok: true } });
  const [device] = await call(router.devices.list, undefined, { context: ctx });
  expect(device?.last).toMatchObject({ action: "probe", ok: true });
  const record: unknown = JSON.parse(
    readFileSync(runLogPath(ctx.cache), "utf8"),
  );
  expect(record).toMatchObject({ device: "dev-1", heldBy: "test", ok: true });
  const log = readFileSync(ctx.log.path, "utf8");
  expect(log).toContain("info action probe on dev-1 started by test");
  expect(log).toContain("info action probe on dev-1 ended passed");
});

test("a payload whose checksum differs fails the probe, naming both", async () => {
  const events = await collect(
    await call(router.devices.run, probe("dev-3"), {
      context: await context(),
    }),
  );
  expect(events.at(-1)).toMatchObject({
    type: "done",
    result: { ok: false, summary: expect.stringMatching(/^pass 1: checksum/) },
  });
});

test("one action per device: a second is BUSY naming the holder; follow sees the run", async () => {
  const ctx = await context();
  const first = await call(router.devices.run, probe("dev-2"), {
    context: ctx,
  });
  const refusal = await call(
    router.devices.run,
    { ...probe("dev-2"), heldBy: "other" },
    { context: ctx },
  ).catch((error: unknown) => error);
  expect(refusal).toMatchObject({
    code: "BUSY",
    data: { device: "dev-2", heldBy: "test", action: "probe" },
  });
  const [listed] = (
    await call(router.devices.list, undefined, { context: ctx })
  ).filter((device) => device.id === "dev-2");
  expect(listed?.run).toMatchObject({ action: "probe", heldBy: "test" });
  const followed = collect(
    await call(
      router.devices.follow,
      { device: DeviceId.parse("dev-2") },
      {
        context: ctx,
      },
    ),
  );
  const started = await collect(first);
  expect(await followed).toEqual(started);
  // Free again once done: the next run starts.
  await collect(
    await call(router.devices.run, probe("dev-2"), { context: ctx }),
  );
});

test("an unknown device is NO_DEVICE; another contract version is SERVER_OUTDATED", async () => {
  const missing = await call(router.devices.run, probe("dev-9"), {
    context: await context(),
  }).catch((error: unknown) => error);
  expect(missing).toMatchObject({
    code: "NO_DEVICE",
    data: { device: "dev-9" },
  });
  const outdated = await call(router.devices.list, undefined, {
    context: await context("999"),
  }).catch((error: unknown) => error);
  expect(outdated).toMatchObject({
    code: "SERVER_OUTDATED",
    data: { server: CONTRACT_VERSION, client: 999 },
  });
});
