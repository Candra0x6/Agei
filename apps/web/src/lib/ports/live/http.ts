import type { z } from "zod";
import { ApiError, apiErrorFromResponse, isAbort, networkError } from "./api-error";

const BASE_URL = (process.env.NEXT_PUBLIC_APP_BASE_URL ?? "").replace(/\/+$/, "");

export type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
};

export function apiUrl(path: string): string {
  return `${BASE_URL}/api${path}`;
}

export function pathId(id: string): string {
  return encodeURIComponent(id);
}

function init({ method = "GET", body, signal }: RequestOptions): RequestInit {
  return {
    method,
    credentials: "include",
    cache: "no-store",
    signal,
    headers: body === undefined ? { accept: "application/json" } : { accept: "application/json", "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  };
}

export async function send(path: string, options: RequestOptions = {}): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(apiUrl(path), init(options));
  } catch (error) {
    if (isAbort(error)) {
      throw error;
    }
    throw networkError(error);
  }
  if (!response.ok) {
    throw await apiErrorFromResponse(response);
  }
  return response;
}

export async function requestJson<S extends z.ZodType>(
  path: string,
  schema: S,
  options: RequestOptions = {},
): Promise<z.output<S>> {
  const response = await send(path, options);
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new ApiError("internal_error", "The server sent a response Agei could not read.", { status: response.status });
  }
  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    throw new ApiError("internal_error", "The server sent a response in an unexpected format.", {
      status: response.status,
      details: parsed.error.issues.slice(0, 5).map((issue) => ({ path: issue.path.join("."), message: issue.message })),
    });
  }
  return parsed.data;
}

export async function requestVoid(path: string, options: RequestOptions = {}): Promise<void> {
  await send(path, options);
}
