// Menu parts: the root, its trigger, the popup below it, actions, a
// heading and single-choice items.
import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import type { ComponentProps } from "react";
import { cn } from "./cn";
import { Check } from "./icons";

/** A menu opened from a trigger; render a Button as MenuTrigger with `render={<Button />}`. */
export const Menu = MenuPrimitive.Root;
export const MenuTrigger = MenuPrimitive.Trigger;
export const MenuRadioGroup = MenuPrimitive.RadioGroup;

/** The popup below its trigger, in a portal so no container clips it. */
export function MenuContent({
  className,
  align = "end",
  sideOffset = 6,
  children,
  ...props
}: Omit<ComponentProps<typeof MenuPrimitive.Popup>, "className"> & {
  className?: string;
  align?: "start" | "center" | "end";
  sideOffset?: number;
}) {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Positioner
        align={align}
        sideOffset={sideOffset}
        className="z-50"
      >
        <MenuPrimitive.Popup
          data-slot="menu-content"
          className={cn(
            "min-w-44 rounded-sm border border-line bg-surface p-1 text-ink shadow-pop outline-none",
            "transition-opacity duration-150 ease-out data-ending-style:opacity-0 data-starting-style:opacity-0",
            className,
          )}
          {...props}
        >
          {children}
        </MenuPrimitive.Popup>
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  );
}

const itemClass =
  "relative flex h-8 select-none items-center gap-2.5 rounded-sm px-2.5 text-md outline-none pointer-coarse:min-h-11 data-disabled:text-ink-3 data-highlighted:bg-surface-hover [&>svg]:size-4 [&>svg]:text-ink-3";

/** Text heading a menu, such as who it is for; not an action. */
export function MenuLabel({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="menu-label"
      className={cn(
        "mb-1 border-line-soft border-b px-2.5 pt-1.5 pb-2.5 text-ink-3 text-sm wrap-anywhere",
        className,
      )}
      {...props}
    />
  );
}

/** An action in a menu; `onClick` runs it and closes the menu. */
export function MenuItem({
  className,
  ...props
}: Omit<ComponentProps<typeof MenuPrimitive.Item>, "className"> & {
  className?: string;
}) {
  return (
    <MenuPrimitive.Item
      data-slot="menu-item"
      className={cn(itemClass, className)}
      {...props}
    />
  );
}

/** One choice of a MenuRadioGroup, checked when it is the group's value; picking it closes the menu. */
export function MenuRadioItem({
  className,
  closeOnClick = true,
  children,
  ...props
}: Omit<ComponentProps<typeof MenuPrimitive.RadioItem>, "className"> & {
  className?: string;
}) {
  return (
    <MenuPrimitive.RadioItem
      data-slot="menu-radio-item"
      className={cn(itemClass, "pr-8", className)}
      closeOnClick={closeOnClick}
      {...props}
    >
      {children}
      <MenuPrimitive.RadioItemIndicator className="absolute right-2.5 flex">
        <Check className="text-accent-text" />
      </MenuPrimitive.RadioItemIndicator>
    </MenuPrimitive.RadioItem>
  );
}
