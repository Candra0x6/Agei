import { slugify } from "@/lib/contracts";

export function uniqueActionName(base: string, takenSlugs: ReadonlySet<string>): string {
  let name = base;
  let counter = 2;
  while (takenSlugs.has(slugify(name))) {
    name = `${base} ${counter}`;
    counter += 1;
  }
  return name;
}
