// The shown device: its state heading (the phase and progress while an
// action runs), the probe with its passes picker, and the run log.
import { type Device, PAGE_HOLDER } from "@__PROJECT__/contract";
import { Button } from "@__PROJECT__/ui/button";
import { Picker } from "@__PROJECT__/ui/picker";
import { Progress } from "@__PROJECT__/ui/progress";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePage } from "../lib/page";
import { type LogLine, type Run, useEntry } from "../lib/runs";

const passOptions = [1, 2, 3, 4, 5].map((passes) => ({
  value: String(passes),
  label: passes === 1 ? "1 pass" : `${passes} passes`,
}));

const percent = (progress: Run["progress"]) =>
  progress && progress.total > 0
    ? Math.floor((progress.done / progress.total) * 100)
    : null;

/** The heading: running with its phase, else how the last action ended. */
function heading(device: Device, run: Run | null) {
  if (run?.running)
    return { text: "Running", tone: "text-ink", detail: run.phase };
  if (device.run !== null)
    return {
      text: "Busy",
      tone: "text-ink",
      detail: `${device.run.action} for ${device.run.heldBy}`,
    };
  const last = device.last;
  if (last === null)
    return { text: "Not run yet", tone: "text-ink", detail: null };
  return {
    text: last.ok ? "Passed" : "Failed",
    tone: last.ok ? "text-ok" : "text-bad",
    detail: last.summary,
  };
}

const logText: Record<LogLine["kind"], string> = {
  out: "text-ink-2",
  err: "text-bad",
  mark: "mt-1.5 block text-ink-3 first:mt-0",
};

/** The run log, kept scrolled to its end while the reader is there. */
function LogView({ lines }: { lines: LogLine[] }) {
  const ref = useRef<HTMLPreElement>(null);
  const pinned = useRef(true);
  // After every render, so new lines stay in view at the end of the log.
  useLayoutEffect(() => {
    const element = ref.current;
    if (element && pinned.current) element.scrollTop = element.scrollHeight;
  });
  return (
    <pre
      ref={ref}
      role="log"
      aria-label="Run log"
      className="max-h-80 overflow-auto whitespace-pre-wrap break-all rounded-sm border border-line-soft bg-page px-3 py-2 font-mono text-xs leading-normal"
      onScroll={(event) => {
        const element = event.currentTarget;
        pinned.current =
          element.scrollTop + element.clientHeight >= element.scrollHeight - 16;
      }}
    >
      {lines.length === 0 ? (
        <span className={logText.mark}>Empty</span>
      ) : (
        lines.map((line) => (
          <span key={line.id} className={logText[line.kind]}>
            {line.text}
            {line.kind === "mark" ? "" : "\n"}
          </span>
        ))
      )}
    </pre>
  );
}

export function DevicePanel({ device }: { device: Device }) {
  const { runs } = usePage();
  const { run, log } = useEntry(runs, device.id);
  const [passes, setPasses] = useState(1);
  const running = run?.running ?? false;
  const busy = device.run !== null || running;
  const { text, tone, detail } = heading(device, run);
  const pct = run?.running ? percent(run.progress) : null;
  // A run another client started is followed into this view; the button
  // spins only for this page's own run.
  const other = device.run !== null && device.run.heldBy !== PAGE_HOLDER;
  useEffect(() => {
    if (other && device.run) runs.follow(device.id, device.run);
  }, [other, device.id, device.run, runs]);
  return (
    <article className="panel relative grid grid-cols-[minmax(0,1fr)] gap-4 overflow-hidden px-6 py-5 max-lg:px-4">
      <header className="grid gap-1.5">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h2 className={`font-[650] text-[1.625rem] leading-[1.15] ${tone}`}>
            {text}
          </h2>
          {detail && (
            <span
              className="min-w-0 flex-1 basis-64 text-ink-2 text-md"
              aria-live="polite"
            >
              {detail}
            </span>
          )}
          {pct !== null && <span className="mono text-ink-2">{pct}%</span>}
        </div>
        <div className="flex items-baseline gap-4 text-ink-2">
          <span className="font-mono font-semibold text-ink text-xl">
            {device.id}
          </span>
          <span>{device.label}</span>
        </div>
      </header>
      <div className="flex flex-wrap items-center gap-2.5">
        <Picker
          label="Passes"
          value={String(passes)}
          options={passOptions}
          onPick={(value) => setPasses(Number(value))}
          disabled={busy}
        />
        <Button
          loading={running && !other}
          disabled={busy}
          onClick={() =>
            void runs.start(device.id, { action: "probe", passes })
          }
        >
          Probe
        </Button>
      </div>
      <LogView lines={log} />
      {busy && (
        <div className="absolute inset-x-0 bottom-0">
          <Progress
            value={pct}
            label={run?.phase ?? "Running"}
            className="h-0.75 bg-line-soft"
          />
        </div>
      )}
    </article>
  );
}
