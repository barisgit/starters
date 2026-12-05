// The progress bar: a fill for a known total, moving stripes for an unknown one.
import { Progress as ProgressPrimitive } from "@base-ui/react/progress";
import { cn } from "./cn";

/**
 * A 6 px bar (CLASSNAME restyles its track); VALUE null runs moving stripes over the full width.
 * Pass the same rounded VALUE that any text beside it shows, so the fill never runs ahead of it.
 */
export function Progress({
  value,
  label,
  className,
}: {
  value: number | null;
  label: string;
  className?: string;
}) {
  return (
    <ProgressPrimitive.Root value={value} aria-label={label}>
      <ProgressPrimitive.Track
        className={cn("h-1.5 overflow-hidden bg-line", className)}
      >
        <ProgressPrimitive.Indicator
          className={cn(
            "block h-full bg-accent",
            value === null && "w-full animate-stripes stripes",
          )}
        />
      </ProgressPrimitive.Track>
    </ProgressPrimitive.Root>
  );
}
