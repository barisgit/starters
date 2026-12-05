// Which device the page shows, and its place in the URL. `?item=<id>` holds
// the shown device, so a reload or a screenshot tool lands on the same one;
// without it, or when that device is gone, the first listed device is shown.
// The page rewrites the parameter (history.replaceState, no new entry)
// whenever the shown device changes.
import { DeviceId } from "@__PROJECT__/contract";

const param = "item";

/** The device id in `search`'s `item` parameter; null without a valid one. */
export function itemFromUrl(search: string): DeviceId | null {
  const parsed = DeviceId.safeParse(new URLSearchParams(search).get(param));
  return parsed.success ? parsed.data : null;
}

/** `href` with its `item` parameter set to `id`, every other part kept. */
export function urlWithItem(href: string, id: DeviceId): string {
  const url = new URL(href);
  url.searchParams.set(param, id);
  return url.href;
}

/** The device shown: the picked one while it is listed, else the first. */
export function shownOf<T extends { id: DeviceId }>(
  picked: DeviceId | null,
  all: readonly T[],
): T | null {
  return all.find((device) => device.id === picked) ?? all[0] ?? null;
}
