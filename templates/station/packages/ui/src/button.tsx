// The button: variants, sizes and a loading state that keeps its width.
import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "./cn";
import { Spinner } from "./icons";

const buttonVariants = cva(
  "relative inline-flex shrink-0 items-center justify-center gap-2.5 whitespace-nowrap rounded-sm border font-semibold transition-colors duration-150",
  {
    variants: {
      variant: {
        primary:
          "border-accent bg-accent text-accent-ink hover:not-disabled:bg-accent-hover",
        outline:
          "border-control-line bg-surface text-ink hover:not-disabled:bg-surface-hover",
        subtle:
          "border-transparent text-accent-text hover:not-disabled:bg-surface-hover",
        /** Opens a destructive action's confirmation. */
        "danger-outline":
          "border-bad-line bg-surface text-bad hover:not-disabled:bg-bad-soft",
        /** Carries out a destructive action, once confirmed. */
        danger: "border-bad bg-bad text-surface hover:not-disabled:bg-bad/85",
      },
      size: {
        /** The step's one primary action. */
        md: "h-10 px-5 text-md",
        sm: "h-8 px-3 text-sm",
        /** Inline with text. */
        xs: "h-5.5 px-1.75 text-xs",
      },
    },
    defaultVariants: { variant: "primary", size: "sm" },
  },
);

type ButtonProps = ComponentProps<typeof ButtonPrimitive> &
  VariantProps<typeof buttonVariants> & {
    /** Disables the button and shows a spinner over its label, keeping its width. */
    loading?: boolean;
  };

export function Button({
  className,
  variant,
  size,
  loading = false,
  disabled = false,
  children,
  ...props
}: ButtonProps) {
  return (
    <ButtonPrimitive
      data-slot="button"
      data-loading={loading || undefined}
      aria-busy={loading || undefined}
      disabled={disabled || loading}
      className={cn(
        buttonVariants({ variant, size }),
        // A disabled button steps back to an outline; a loading one keeps its colours.
        !loading &&
          "disabled:border-line disabled:bg-transparent disabled:text-ink-3",
        className,
      )}
      {...props}
    >
      {loading ? (
        <>
          <span className="invisible inline-flex items-center gap-2.5">
            {children}
          </span>
          <Spinner className="absolute" />
        </>
      ) : (
        children
      )}
    </ButtonPrimitive>
  );
}
