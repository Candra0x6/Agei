import { PortError } from "@agei/shared";

type Bucket = { count: number; resetAt: number };
type LimitGlobal = typeof globalThis & { __ageiRateLimits?: Map<string, Bucket> };

const store = globalThis as LimitGlobal;

function buckets(): Map<string, Bucket> {
  store.__ageiRateLimits ??= new Map();
  return store.__ageiRateLimits;
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim();
  return first ? first : (request.headers.get("x-real-ip") ?? "unknown");
}

export function rateLimit(request: Request, scope: string, max: number, windowMs: number): void {
  rateLimitKey(`${scope}:${clientIp(request)}`, max, windowMs);
}

export function rateLimitKey(key: string, max: number, windowMs: number): void {
  const now = Date.now();
  const table = buckets();
  if (table.size > 5000) {
    for (const [stale, bucket] of table) {
      if (bucket.resetAt <= now) {
        table.delete(stale);
      }
    }
  }
  const bucket = table.get(key);
  if (bucket === undefined || bucket.resetAt <= now) {
    table.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  bucket.count += 1;
  if (bucket.count > max) {
    throw new PortError("rate_limited", "Too many requests. Wait a moment and try again.");
  }
}
