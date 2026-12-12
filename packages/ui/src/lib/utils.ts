import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * `cn` merges class lists and lets the last conflicting utility win. The two
 * type presets of `styles/tokens.css` (`text-label`, `text-readout`) are
 * registered here: left unknown, twMerge reads `text-label` as a text colour
 * and silently drops a `text-muted-foreground` next to it.
 */
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ["label", "readout"],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
