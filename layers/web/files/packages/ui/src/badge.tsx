// The badge: a short label for a topic, a status or a count.
import type { ComponentProps } from "react";
import { cn } from "./cn";

const tones = {
  neutral: "border-line bg-surface-2 text-ink-2",
  accent: "border-accent-line bg-accent-soft text-accent-text",
  ok: "border-ok-line bg-ok-soft text-ok",
  warn: "border-warn-line bg-warn-soft text-warn",
  bad: "border-bad-line bg-bad-soft text-bad",
};

/** A short label in one of five tones. Colour is never its only meaning: the text says it. */
export function Badge({
  tone = "neutral",
  className,
  ...props
}: ComponentProps<"span"> & { tone?: keyof typeof tones }) {
  return (
    <span
      data-slot="badge"
      className={cn(
        "inline-flex h-5.5 items-center gap-1 whitespace-nowrap rounded-sm border px-1.5 font-[550] text-xs [&_svg]:size-3",
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}
