import * as Primitive from "@radix-ui/react-dropdown-menu";
import { Check } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "../lib/cn";

/** A menu opened from a trigger; put a Button in MenuTrigger with `asChild`. */
export const Menu = Primitive.Root;
export const MenuTrigger = Primitive.Trigger;
export const MenuRadioGroup = Primitive.RadioGroup;

/** The floating list, in a portal so no container clips it. */
export function MenuContent({
  className,
  align = "end",
  sideOffset = 6,
  ...props
}: ComponentProps<typeof Primitive.Content>) {
  return (
    <Primitive.Portal>
      <Primitive.Content
        align={align}
        sideOffset={sideOffset}
        className={cn(
          "z-50 min-w-44 rounded-lg border border-line bg-surface p-1 text-fg shadow-popover",
          className,
        )}
        {...props}
      />
    </Primitive.Portal>
  );
}

const itemClass =
  "relative flex h-9 cursor-pointer select-none items-center gap-2 rounded-md px-2.5 text-base outline-none pointer-coarse:min-h-11 data-disabled:cursor-default data-highlighted:bg-surface-muted data-disabled:text-fg-disabled [&>svg]:size-4 [&>svg]:text-fg-subtle";

/** Text heading a menu, such as who the menu is for; not an action. */
export function MenuLabel({
  className,
  ...props
}: ComponentProps<typeof Primitive.Label>) {
  return (
    <Primitive.Label
      className={cn(
        "border-line border-b px-2.5 pt-1.5 pb-2.5 mb-1 text-fg-subtle text-sm wrap-anywhere",
        className,
      )}
      {...props}
    />
  );
}

/** An action in a menu. */
export function MenuItem({
  className,
  ...props
}: ComponentProps<typeof Primitive.Item>) {
  return <Primitive.Item className={cn(itemClass, className)} {...props} />;
}

/** One choice of a MenuRadioGroup, checked when it is the group's value. */
export function MenuRadioItem({
  className,
  children,
  ...props
}: ComponentProps<typeof Primitive.RadioItem>) {
  return (
    <Primitive.RadioItem
      className={cn(itemClass, "pr-8", className)}
      {...props}
    >
      {children}
      <Primitive.ItemIndicator className="absolute right-2.5 flex">
        <Check aria-hidden="true" className="size-4 text-accent" />
      </Primitive.ItemIndicator>
    </Primitive.RadioItem>
  );
}
