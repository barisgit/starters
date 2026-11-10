import type { ComponentProps } from "react";
import { cn } from "../lib/cn";
import { focusRing } from "../lib/focus";

/** Shared look of single-line and multi-line text controls. */
export const textControl = cn(
  "w-full min-w-0 rounded-md border border-line-control bg-surface px-2 text-base text-fg",
  "placeholder:text-fg-subtle aria-invalid:border-danger",
  "disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:text-fg-disabled",
  "focus-visible:outline-offset-0",
  focusRing,
);

/** A single-line text input. Put it in a Field for its label, help and error. */
export function Input({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      className={cn(textControl, "h-7 pointer-coarse:min-h-9", className)}
      {...props}
    />
  );
}
