import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const FONT_SIZES = [
  "label",
  "control",
  "body",
  "lead",
  "heading",
  "title",
  "numeral",
  "numeral-lg",
];
const RADII = ["pill", "frame", "card", "node", "field"];

const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [{ text: FONT_SIZES }],
      rounded: [{ rounded: RADII }],
      "rounded-t": [{ "rounded-t": RADII }],
      "rounded-b": [{ "rounded-b": RADII }],
      "rounded-l": [{ "rounded-l": RADII }],
      "rounded-r": [{ "rounded-r": RADII }],
    },
  },
});

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
