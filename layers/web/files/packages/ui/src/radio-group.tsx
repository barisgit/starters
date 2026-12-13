// A radio group whose options are whole cards.
import { Radio as RadioPrimitive } from "@base-ui/react/radio";
import { RadioGroup as RadioGroupPrimitive } from "@base-ui/react/radio-group";
import type { ComponentProps } from "react";
import { cn } from "./cn";

export function RadioGroup<Value>({
  className,
  ...props
}: Omit<ComponentProps<typeof RadioGroupPrimitive<Value>>, "className"> & {
  className?: string;
}) {
  return (
    <RadioGroupPrimitive<Value>
      data-slot="radio-group"
      className={cn("grid gap-1", className)}
      {...props}
    />
  );
}

/** A whole option is the radio: indicator, then whatever the option shows. */
export function RadioCard<Value>({
  className,
  children,
  ...props
}: Omit<ComponentProps<typeof RadioPrimitive.Root<Value>>, "className"> & {
  className?: string;
}) {
  return (
    <RadioPrimitive.Root<Value>
      data-slot="radio-card"
      className={cn(
        "group grid w-full grid-cols-[auto_1fr_auto] items-center gap-2.5 rounded-sm leading-[1.55] border border-line-soft bg-surface px-2.5 py-1.75 text-left text-sm text-ink",
        "hover:not-data-checked:bg-surface-hover data-checked:border-accent",
        className,
      )}
      {...props}
    >
      <span className="grid size-4 place-items-center rounded-full border border-control-line bg-surface-2 group-data-checked:border-accent group-data-checked:bg-accent">
        <RadioPrimitive.Indicator className="size-1.5 rounded-full bg-accent-ink" />
      </span>
      {children}
    </RadioPrimitive.Root>
  );
}
