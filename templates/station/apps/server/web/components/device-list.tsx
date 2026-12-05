// The device list: every attached device with what it is doing now or how
// its last action ended; picking a row shows that device.
import type { Device, DeviceId } from "@__PROJECT__/contract";
import { usePage } from "../lib/page";
import { useEntry } from "../lib/runs";

function state(device: Device, runningHere: boolean) {
  if (device.run !== null || runningHere)
    return { text: "Running", tone: "text-accent-text" };
  if (device.last === null) return { text: "Not run yet", tone: "text-ink-3" };
  return device.last.ok
    ? { text: "Passed", tone: "text-ok" }
    : { text: "Failed", tone: "text-bad" };
}

function Row({
  device,
  shown,
  onPick,
}: {
  device: Device;
  shown: boolean;
  onPick: (id: DeviceId) => void;
}) {
  const { runs } = usePage();
  const { text, tone } = state(
    device,
    useEntry(runs, device.id).run?.running ?? false,
  );
  return (
    <li className="last:*:border-b-0">
      <button
        type="button"
        className="grid w-full grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 border-line-soft border-b px-4 py-2 text-left hover:bg-surface-hover aria-[current=true]:bg-surface-2 aria-[current=true]:inset-ring aria-[current=true]:inset-ring-accent-line"
        aria-current={shown ? "true" : undefined}
        onClick={() => onPick(device.id)}
      >
        <span className="mono font-[550] text-ink">{device.id}</span>
        <span className={`font-[550] text-sm ${tone}`}>{text}</span>
        <span className="col-span-full text-ink-2 text-sm">{device.label}</span>
      </button>
    </li>
  );
}

export function DeviceList({
  devices,
  shown,
  onPick,
}: {
  devices: Device[];
  shown: DeviceId | null;
  onPick: (id: DeviceId) => void;
}) {
  return (
    <section className="panel overflow-hidden" aria-labelledby="devices-h">
      <h2
        id="devices-h"
        className="border-line border-b px-4 py-3.5 font-[650] text-ink text-sm"
      >
        {devices.length} {devices.length === 1 ? "device" : "devices"}
      </h2>
      <ul>
        {devices.map((device) => (
          <Row
            key={device.id}
            device={device}
            shown={device.id === shown}
            onPick={onPick}
          />
        ))}
      </ul>
    </section>
  );
}
