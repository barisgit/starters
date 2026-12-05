// Popover parts: the focus-trapping root, trigger, close, and the popup below
// its trigger.
import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import type { ComponentProps } from "react";
import { cn } from "./cn";

/** Focus stays inside while open and returns to the trigger on close, as a picker needs. */
export function Popover(props: ComponentProps<typeof PopoverPrimitive.Root>) {
  return (
    <PopoverPrimitive.Root data-slot="popover" modal="trap-focus" {...props} />
  );
}

export const PopoverTrigger = PopoverPrimitive.Trigger;
export const PopoverClose = PopoverPrimitive.Close;

/** The popup below its trigger, left-aligned: one surface with the page's shadow. */
export function PopoverContent({
  className,
  sideOffset = 8,
  children,
  ...props
}: ComponentProps<typeof PopoverPrimitive.Popup> & { sideOffset?: number }) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Positioner
        side="bottom"
        align="start"
        sideOffset={sideOffset}
        className="z-50"
      >
        <PopoverPrimitive.Popup
          data-slot="popover-content"
          className={cn(
            "rounded-sm border border-line bg-surface px-4 py-3 text-ink shadow-pop outline-none",
            "transition-opacity duration-150 ease-out data-ending-style:opacity-0 data-starting-style:opacity-0",
            className,
          )}
          {...props}
        >
          {children}
        </PopoverPrimitive.Popup>
      </PopoverPrimitive.Positioner>
    </PopoverPrimitive.Portal>
  );
}
