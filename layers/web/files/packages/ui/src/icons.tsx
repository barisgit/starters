// The kit's inline SVG icons: chevron, cross, check, the status marks and
// the spinner. Screens bring their own icon set.
import { cn } from "./cn";

/** A 12 px chevron pointing down, as in a picker trigger. */
export function Chevron({ className }: { className?: string }) {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      className={cn("size-3 flex-none", className)}
      aria-hidden="true"
    >
      <path
        d="M2.5 4.5 6 8l3.5-3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** A 12 px cross, as in a close button. */
export function Cross({ className }: { className?: string }) {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      className={cn("size-3 flex-none", className)}
      aria-hidden="true"
    >
      <path
        d="m3 3 6 6M9 3 3 9"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** An open ring turning in the text colour: a control's own work in progress. */
export function Spinner({ className }: { className?: string }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      className={cn("size-4 flex-none animate-spin", className)}
      aria-hidden="true"
    >
      <circle
        cx="8"
        cy="8"
        r="6.25"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.3"
        strokeWidth="1.75"
      />
      <path
        d="M8 1.75A6.25 6.25 0 0 1 14.25 8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** A 16 px check mark, as beside a chosen option. */
export function Check({ className }: { className?: string }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      className={cn("size-4 flex-none", className)}
      aria-hidden="true"
    >
      <path
        d="m3.5 8.5 3 3 6-7"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const marks = {
  /** An i in a ring: information. */
  info: "M8 7.25v4M8 4.75v.01",
  /** A check in a ring: done or confirmed. */
  ok: "m5.25 8.25 1.9 1.9 3.6-4.15",
  /** An exclamation in a ring: a warning or an error. */
  alert: "M8 4.5v4.25M8 11.25v.01",
};

/** A 16 px status mark in the text colour: a ring around an i, a check or an exclamation. */
export function StatusMark({
  kind,
  className,
}: {
  kind: keyof typeof marks;
  className?: string;
}) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      className={cn("size-4 flex-none", className)}
      aria-hidden="true"
    >
      <circle
        cx="8"
        cy="8"
        r="6.25"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path
        d={marks[kind]}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
