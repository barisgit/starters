// An Item is the sample record of the canonical path: a titled entry owned
// by one user. Replace it with the product's first real record.

/**
 * The statuses an Item can have: the registry every layer reads. The Convex
 * schema validates against the ids, and the web app shows the label in the
 * badge tone, so a new status is one entry here.
 */
export const itemStatusIds = ["open", "done"] as const;

export type ItemStatus = (typeof itemStatusIds)[number];

export const itemStatuses = {
  open: { label: "Open", tone: "neutral", next: "done" },
  done: { label: "Done", tone: "ok", next: "open" },
} as const satisfies Record<
  ItemStatus,
  { label: string; tone: "neutral" | "ok"; next: ItemStatus }
>;

export const itemTitleMaxLength = 200;

/** A title as stored: trimmed, not empty, at most itemTitleMaxLength characters. */
export function parseItemTitle(
  raw: string,
): { ok: true; title: string } | { ok: false; reason: string } {
  const title = raw.trim();
  if (title === "") return { ok: false, reason: "Enter a title." };
  if (title.length > itemTitleMaxLength)
    return {
      ok: false,
      reason: `Keep the title to ${itemTitleMaxLength} characters.`,
    };
  return { ok: true, title };
}
