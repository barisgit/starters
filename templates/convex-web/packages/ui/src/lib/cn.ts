import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// tailwind-merge reads unknown `text-*` names as colours, so without this
// `cn("text-md", "text-fg")` would drop the size.
const twMerge = extendTailwindMerge({
  extend: { theme: { text: ["md"] } },
});

/** Joins class names and lets later Tailwind utilities override earlier ones. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
