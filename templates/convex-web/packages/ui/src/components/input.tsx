import type { ComponentProps } from "react";
import { cn } from "../lib/cn";
import { focusRing } from "../lib/focus";

/** Shared look of single-line and multi-line text controls. */
export const textControl = cn(
  "w-full min-w-0 rounded-md border border-line-control bg-surface px-3 text-base text-fg transition-[border-color] duration-150",
  "placeholder:text-fg-subtle hover:not-disabled:border-fg-subtle aria-invalid:border-danger",
  "disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:text-fg-disabled",
  focusRing,
  "focus-visible:outline-offset-0",
);

/** A single-line text input. Put it in a Field for its label, help and error. */
export function Input({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      className={cn(textControl, "h-9 pointer-coarse:min-h-11", className)}
      {...props}
    />
  );
}
