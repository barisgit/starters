import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "../lib/cn";

const badgeVariants = cva(
  "inline-flex h-5.5 items-center gap-1 whitespace-nowrap rounded-full px-2 font-medium text-xs ring-1 ring-inset [&_svg]:size-3",
  {
    variants: {
      tone: {
        neutral: "bg-surface-muted text-fg-muted ring-line",
        accent: "bg-accent-soft text-accent ring-accent/25",
        ok: "bg-ok-soft text-ok ring-ok/25",
        warn: "bg-warn-soft text-warn ring-warn/25",
        danger: "bg-danger-soft text-danger ring-danger/25",
      },
    },
    defaultVariants: { tone: "neutral" },
  },
);

/** A short label: a topic, a status or a count. Colour is never its only meaning. */
export function Badge({
  tone,
  className,
  ...props
}: ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}
