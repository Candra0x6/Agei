export const SLUG_PATTERN = /^[a-z0-9_-]{3,48}$/;

export function slugify(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9_\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48)
    .replace(/-$/g, "");
}

export function slugProblem(slug: string): string | null {
  if (slug.length < 3) {
    return "The name is too short. Use at least 3 letters or digits.";
  }
  if (!SLUG_PATTERN.test(slug)) {
    return "The address can only use lowercase letters, digits, - and _.";
  }
  return null;
}

export function toolNameFromSlug(slug: string): string {
  return slug.replace(/-/g, "_");
}

export function uniqueSlug(base: string, taken: ReadonlySet<string>): string {
  if (!taken.has(base)) {
    return base;
  }
  for (let counter = 2; counter < 1000; counter += 1) {
    const suffix = `-${counter}`;
    const candidate = `${base.slice(0, 48 - suffix.length)}${suffix}`;
    if (!taken.has(candidate)) {
      return candidate;
    }
  }
  return `${base.slice(0, 40)}-${taken.size}`;
}
