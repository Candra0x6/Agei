import type { TemplateToken } from "@/lib/contracts";

export type TemplateTrigger = { start: number; query: string };

const OPEN_FRAGMENT = /^\s*[A-Za-z0-9_.-]*$/;

export function findTemplateTrigger(value: string, caret: number): TemplateTrigger | null {
  const before = value.slice(0, caret);
  const open = before.lastIndexOf("{{");
  if (open === -1) {
    return null;
  }
  const fragment = before.slice(open + 2);
  if (fragment.includes("}}") || !OPEN_FRAGMENT.test(fragment)) {
    return null;
  }
  return { start: open, query: fragment.trim() };
}

export function filterTokens(
  tokens: readonly TemplateToken[],
  query: string,
  limit = 8,
): TemplateToken[] {
  const needle = query.toLowerCase();
  const matches =
    needle === "" ? tokens : tokens.filter((token) => token.label.toLowerCase().includes(needle));
  return matches.slice(0, limit);
}

export function applySuggestion(
  value: string,
  caret: number,
  trigger: TemplateTrigger,
  token: string,
): { value: string; caret: number } {
  const tail = value.slice(caret);
  const rest = tail.startsWith("}}") ? tail.slice(2) : tail;
  const head = value.slice(0, trigger.start);
  return { value: `${head}${token}${rest}`, caret: head.length + token.length };
}

export function insertOpening(value: string, caret: number): { value: string; caret: number } {
  const next = `${value.slice(0, caret)}{{${value.slice(caret)}`;
  return { value: next, caret: caret + 2 };
}
