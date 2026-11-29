import { type ErrorCode, isErrorCode, PortError } from "@agei/shared";
import type { z } from "zod";

export function stringify(data: unknown): string {
  return JSON.stringify(data, (_key, value: unknown) => (typeof value === "bigint" ? value.toString() : value));
}

export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}

export function noContent(headers: Record<string, string> = {}): Response {
  return new Response(null, { status: 204, headers: { "cache-control": "no-store", ...headers } });
}

export function errorBody(code: ErrorCode, message: string, details?: unknown) {
  return { error: { code, message, ...(details === undefined ? {} : { details }) } };
}

export function errorResponse(error: unknown): Response {
  if (error instanceof PortError && isErrorCode(error.code)) {
    return json(errorBody(error.code, error.message, error.details), error.status ?? 500);
  }
  const reason = error instanceof Error ? error.message : "unknown";
  console.error(`[agei] unhandled error: ${reason}`);
  return json(errorBody("internal_error", "Something went wrong on our side. Try again in a moment."), 500);
}

export type RouteHandler<Args extends unknown[]> = (request: Request, ...args: Args) => Promise<Response>;

export function guarded<Args extends unknown[]>(handler: RouteHandler<Args>): RouteHandler<Args> {
  return async (request, ...args) => {
    try {
      return await handler(request, ...args);
    } catch (error) {
      return errorResponse(error);
    }
  };
}

export const MAX_BODY_BYTES = 1_000_000;

export async function readJson(request: Request, maxBytes = MAX_BODY_BYTES): Promise<unknown> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new PortError("payload_too_large", "The request body is too large.");
  }
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > maxBytes) {
    throw new PortError("payload_too_large", "The request body is too large.");
  }
  if (text.trim() === "") {
    throw new PortError("validation_failed", "The request body must be JSON.");
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new PortError("validation_failed", "The request body is not valid JSON.");
  }
}

export function parseWith<S extends z.ZodType>(schema: S, value: unknown, what = "The request"): z.output<S> {
  const result = schema.safeParse(value);
  if (!result.success) {
    const first = result.error.issues[0];
    const where = first && first.path.length > 0 ? ` (${first.path.join(".")})` : "";
    throw new PortError("validation_failed", `${what} is not valid${where}.`, {
      details: result.error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })),
    });
  }
  return result.data;
}
