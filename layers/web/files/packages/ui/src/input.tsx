// The text input: one line, as tall as a button so the two sit in a row.
import { Input as InputPrimitive } from "@base-ui/react/input";
import type { ComponentProps } from "react";
import { cn } from "./cn";

/** A single-line text input. Put it in a Field for its label, help and error. */
export function Input({
  className,
  ...props
}: Omit<ComponentProps<typeof InputPrimitive>, "className"> & {
  className?: string;
}) {
  return (
    <InputPrimitive
      data-slot="input"
      className={cn(
        "h-10 w-full min-w-0 rounded-sm border border-control-line bg-surface px-3 text-ink text-md transition-colors duration-150 pointer-coarse:min-h-11",
        "placeholder:text-ink-3 hover:not-disabled:border-ink-3 focus-visible:outline-offset-0 data-invalid:border-bad",
        "disabled:cursor-not-allowed disabled:border-line disabled:bg-surface-2 disabled:text-ink-3",
        className,
      )}
      {...props}
    />
  );
}
