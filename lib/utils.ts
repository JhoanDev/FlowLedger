import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * tailwind-merge must know our custom theme tokens, otherwise it misreads
 * e.g. `text-heading` as a text colour and drops it next to `text-foreground`.
 */
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [{ text: ["display", "title", "heading", "caption"] }],
      shadow: [{ shadow: ["soft", "elevated", "overlay"] }],
      ease: [{ ease: ["out-expo"] }],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
