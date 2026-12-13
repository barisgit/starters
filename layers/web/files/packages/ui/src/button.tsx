// The button: four variants in two sizes, a loading state that keeps its
// width, and `render` for a link that looks like a button.
import { Button as ButtonPrimitive } from "@base-ui/react/button";
import type { ComponentProps } from "react";
import { cn } from "./cn";
import { Spinner } from "./icons";

/** One primary per region; danger only for destructive actions. */
const variants = {
  primary:
    "border-accent bg-accent text-accent-ink hover:not-disabled:border-accent-hover hover:not-disabled:bg-accent-hover",
  secondary:
    "border-control-line bg-surface text-ink hover:not-disabled:bg-surface-hover",
  quiet:
    "border-transparent bg-transparent text-ink-2 hover:not-disabled:bg-surface-hover hover:not-disabled:text-ink",
  danger:
    "border-bad bg-bad text-bad-ink hover:not-disabled:border-bad-hover hover:not-disabled:bg-bad-hover",
};

const sizes = {
  sm: "h-8 gap-1.5 px-3 text-sm [&_svg]:size-3.5",
  md: "h-10 gap-2.5 px-5 text-md [&_svg]:size-4",
};

export type ButtonProps = Omit<
  ComponentProps<typeof ButtonPrimitive>,
  "className"
> & {
  className?: string;
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
  /** Disables the button and shows a spinner over its label, keeping its width. */
  loading?: boolean;
};

/**
 * A button. For a link styled as one, pass `render={<a href="…" />}` (or
 * the router's link) with `nativeButton={false}`. On touch screens every
 * size grows to a 44 px target.
 */
export function Button({
  variant = "primary",
  size = "md",
  className,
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
        "relative inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap rounded-sm border font-semibold no-underline transition-colors duration-150 pointer-coarse:min-h-11",
        variants[variant],
        sizes[size],
        // A disabled button steps back to an outline; a loading one keeps its colours.
        !loading &&
          "disabled:border-line disabled:bg-transparent disabled:text-ink-3",
        loading && "cursor-progress",
        className,
      )}
      {...props}
    >
      {loading ? (
        <>
          <span className="inline-flex items-center gap-[inherit] opacity-0">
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
