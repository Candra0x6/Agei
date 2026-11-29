import { isErrorCode, PortError, type PortErrorCode } from "@/lib/contracts";
import { z } from "zod";

const errorBodySchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
});

const STATUS_FALLBACK: Record<number, PortErrorCode> = {
  400: "validation_failed",
  401: "unauthorized",
  403: "forbidden",
  404: "not_found",
  413: "payload_too_large",
  429: "rate_limited",
  502: "rpc_unavailable",
  504: "node_timeout",
};

export class ApiError extends PortError {
  constructor(code: PortErrorCode, message: string, options: { status?: number; details?: unknown } = {}) {
    super(code, message, options);
    this.name = "ApiError";
  }
}

export function codeFromStatus(status: number): PortErrorCode {
  return STATUS_FALLBACK[status] ?? "internal_error";
}

export async function apiErrorFromResponse(response: Response): Promise<ApiError> {
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  const parsed = errorBodySchema.safeParse(body);
  if (parsed.success) {
    const { code, message, details } = parsed.data.error;
    return new ApiError(isErrorCode(code) ? code : codeFromStatus(response.status), message, {
      status: response.status,
      details,
    });
  }
  return new ApiError(codeFromStatus(response.status), "The server sent a response Agei could not read.", {
    status: response.status,
  });
}

export function networkError(cause: unknown): ApiError {
  const reason = cause instanceof Error ? cause.message : "unknown";
  return new ApiError("network_error", "Could not reach the Agei server. Check your connection and try again.", {
    details: { reason },
  });
}

export function isAbort(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}
