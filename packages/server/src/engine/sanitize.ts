const SECRET_KEY = /^(authorization|x-api-key|api[-_]?key|private[-_]?key|secret|password|cookie|set-cookie)$/i;
const BEARER = /Bearer\s+[A-Za-z0-9._~+/=-]+/g;
const AGENT_KEY = /agei_live_[A-Za-z0-9_-]+/g;
const MAX_STRING = 2000;
const MAX_ITEMS = 50;
const MAX_DEPTH = 8;
const REDACTED = "«redacted»";

function cleanString(value: string): string {
  const stripped = value.replace(BEARER, `Bearer ${REDACTED}`).replace(AGENT_KEY, REDACTED);
  return stripped.length > MAX_STRING ? `${stripped.slice(0, MAX_STRING)}…` : stripped;
}

export function redact(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) {
    return value ?? null;
  }
  if (typeof value === "string") {
    return cleanString(value);
  }
  if (typeof value === "bigint") {
    return value.toString();
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  if (depth >= MAX_DEPTH) {
    return "…";
  }
  if (Array.isArray(value)) {
    return value.slice(0, MAX_ITEMS).map((item) => redact(item, depth + 1));
  }
  if (typeof value === "object") {
    const entries = Object.entries(value).slice(0, MAX_ITEMS * 2);
    return Object.fromEntries(
      entries.map(([key, item]) => [key, SECRET_KEY.test(key) ? REDACTED : redact(item, depth + 1)]),
    );
  }
  return null;
}

export function byteSize(value: unknown): number {
  try {
    const text = JSON.stringify(value, (_key, item: unknown) => (typeof item === "bigint" ? item.toString() : item));
    return new TextEncoder().encode(text ?? "").byteLength;
  } catch {
    return Number.MAX_SAFE_INTEGER;
  }
}
