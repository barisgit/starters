// `cn`: joins class names and resolves Tailwind conflicts between the
// theme's own tokens.
import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/** The theme's names (styles.css), so a later class replaces an earlier one of its group. */
const merge = extendTailwindMerge({
  extend: {
    theme: {
      color: [
        "page",
        "surface",
        "surface-2",
        "surface-hover",
        "line",
        "line-soft",
        "control-line",
        "ink",
        "ink-2",
        "ink-3",
        "accent",
        "accent-hover",
        "accent-ink",
        "accent-text",
        "accent-soft",
        "accent-line",
        "ok",
        "ok-soft",
        "ok-line",
        "warn",
        "warn-soft",
        "warn-line",
        "bad",
        "bad-soft",
        "bad-line",
        "neutral-soft",
        "neutral-line",
      ],
      text: ["2xs", "xs", "code", "sm", "md", "lg", "xl"],
      radius: ["sm"],
      shadow: ["pop"],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return merge(clsx(inputs));
}
