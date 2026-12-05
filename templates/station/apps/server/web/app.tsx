// The page root: polls the devices every second, picks the device shown
// (lib/selection.ts: `?item=`, else the first) and keeps the URL on it.
import type { DeviceId } from "@__PROJECT__/contract";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { DeviceList } from "./components/device-list";
import { DevicePanel } from "./components/device-panel";
import { errorText, isOutdated } from "./lib/api";
import { usePage } from "./lib/page";
import { itemFromUrl, shownOf, urlWithItem } from "./lib/selection";

export function App() {
  const { api } = usePage();
  const devices = useQuery(
    api.orpc.devices.list.queryOptions({
      refetchInterval: 1000,
      refetchIntervalInBackground: true,
    }),
  );
  const [picked, setPicked] = useState<DeviceId | null>(() =>
    itemFromUrl(location.search),
  );
  const all = devices.data ?? [];
  const shown = shownOf(picked, all);
  const shownId = shown?.id;
  useEffect(() => {
    if (shownId)
      history.replaceState(
        history.state,
        "",
        urlWithItem(location.href, shownId),
      );
  }, [shownId]);
  return (
    <>
      <header className="mx-auto flex max-w-page items-baseline gap-4 px-8 pt-5 pb-4 max-lg:px-3">
        <h1 className="font-[650] text-lg">__PROJECT__</h1>
        {devices.isError && (
          <span className="ml-auto font-semibold text-bad text-sm">
            {isOutdated(devices.error)
              ? errorText(devices.error).title
              : "Server not responding"}
          </span>
        )}
      </header>
      <main className="mx-auto grid max-w-page grid-cols-[minmax(0,1fr)_21rem] items-start gap-5 px-8 pb-12 max-lg:grid-cols-[minmax(0,1fr)] max-lg:px-3">
        <section className="min-w-0" aria-label="Device">
          {shown ? (
            <DevicePanel key={shown.id} device={shown} />
          ) : (
            devices.data && (
              <article className="panel px-6 py-5 text-ink-2">
                No devices attached. Start the server with{" "}
                <code className="mono">--fake</code> for simulated ones, or add
                a driver in <code className="mono">crates/devices</code>.
              </article>
            )
          )}
        </section>
        <aside className="sticky top-4">
          <DeviceList
            devices={all}
            shown={shown?.id ?? null}
            onPick={setPicked}
          />
        </aside>
      </main>
    </>
  );
}
