import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "../lib/cn";
import { focusRing } from "../lib/focus";

/**
 * Button classes, exported for the rare element that cannot be a Button or
 * take `asChild`. One primary per region; danger is for destructive actions.
 * On touch screens every size grows to a 44px target.
 */
export const buttonVariants = cva(
  [
    "inline-flex shrink-0 cursor-pointer select-none items-center justify-center gap-2 whitespace-nowrap rounded-md border font-medium no-underline transition-[color,background-color,border-color] duration-150",
    "disabled:cursor-default disabled:opacity-55 aria-busy:cursor-progress",
    "pointer-coarse:min-h-11",
    focusRing,
  ],
  {
    variants: {
      variant: {
        primary:
          "border-accent bg-accent text-on-accent hover:not-disabled:border-accent-hover hover:not-disabled:bg-accent-hover",
        secondary:
          "border-line-strong bg-surface text-fg hover:not-disabled:bg-surface-muted",
        quiet:
          "border-transparent bg-transparent text-fg-muted hover:not-disabled:bg-surface-muted hover:not-disabled:text-fg",
        danger:
          "border-danger bg-danger text-on-danger hover:not-disabled:border-danger-hover hover:not-disabled:bg-danger-hover",
      },
      size: {
        sm: "h-8 px-2.5 text-sm [&_svg]:size-3.5",
        md: "h-9 px-3.5 text-base [&_svg]:size-4",
        lg: "h-10 px-4 text-base [&_svg]:size-4",
      },
    },
    defaultVariants: { variant: "secondary", size: "md" },
  },
);

type ButtonVariants = VariantProps<typeof buttonVariants>;

export type ButtonProps = ComponentProps<"button"> &
  ButtonVariants & {
    /** Render the single child (a link, usually) with button styling instead of a <button>. */
    asChild?: boolean;
    /** Disables the button and shows a spinner; ignored with asChild. */
    loading?: boolean;
  };

/** A button, or a link styled as one with `asChild`. */
export function Button({
  asChild = false,
  loading = false,
  variant,
  size,
  className,
  type = "button",
  disabled,
  children,
  ...props
}: ButtonProps) {
  const classes = cn(buttonVariants({ variant, size }), className);
  if (asChild)
    return (
      <Slot className={classes} {...props}>
        {children}
      </Slot>
    );
  return (
    <button
      type={type}
      className={classes}
      disabled={disabled === true || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading && <LoaderCircle aria-hidden="true" className="animate-spin" />}
      {children}
    </button>
  );
}
