// The button: the page's one action style, with a loading state that keeps
// its width.
import { Button as ButtonPrimitive } from "@base-ui/react/button";
import type { ComponentProps } from "react";
import { cn } from "./cn";
import { Spinner } from "./icons";

type ButtonProps = ComponentProps<typeof ButtonPrimitive> & {
  /** Disables the button and shows a spinner over its label, keeping its width. */
  loading?: boolean;
};

export function Button({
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
        "relative inline-flex h-10 shrink-0 items-center justify-center gap-2.5 whitespace-nowrap rounded-sm border border-accent bg-accent px-5 font-semibold text-accent-ink text-md transition-colors duration-150 hover:not-disabled:bg-accent-hover",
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
