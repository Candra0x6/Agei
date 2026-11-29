import { z } from "zod";
import { agentToolSchema, PortError, toolCallResultSchema } from "@/lib/contracts";
import type { McpPort } from "../types";
import { ApiError, apiErrorFromResponse, networkError } from "./api-error";

const toolsResultSchema = z.object({ tools: z.array(agentToolSchema) });
const rpcErrorSchema = z.object({ code: z.number(), message: z.string() });

async function rpc<S extends z.ZodType>(
  args: { url: string; key: string; method: string; params?: unknown },
  schema: S,
): Promise<z.output<S>> {
  let response: Response;
  try {
    response = await fetch(args.url, {
      method: "POST",
      cache: "no-store",
      headers: {
        authorization: `Bearer ${args.key}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: args.method, params: args.params ?? {} }),
    });
  } catch (error) {
    throw networkError(error);
  }
  if (!response.ok) {
    const failure = await apiErrorFromResponse(response);
    if (response.status === 401) {
      throw new ApiError("unauthorized", "This key was not accepted by the MCP endpoint.", {
        status: 401,
        details: { reason: "unknown" },
      });
    }
    throw failure;
  }
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new ApiError("internal_error", "The MCP endpoint sent a response Agei could not read.", { status: response.status });
  }
  const envelope = z.object({ result: z.unknown().optional(), error: rpcErrorSchema.optional() }).safeParse(payload);
  if (!envelope.success) {
    throw new ApiError("internal_error", "The MCP endpoint sent a response in an unexpected format.");
  }
  if (envelope.data.error !== undefined) {
    throw new PortError("upstream_mcp_error", envelope.data.error.message);
  }
  const parsed = schema.safeParse(envelope.data.result);
  if (!parsed.success) {
    throw new ApiError("internal_error", "The MCP endpoint sent a result in an unexpected format.");
  }
  return parsed.data;
}

export function createLiveMcp(): McpPort {
  return {
    listTools: ({ url, key }) => rpc({ url, key, method: "tools/list" }, toolsResultSchema),
    callTool: ({ url, key, tool, arguments: toolArguments }) =>
      rpc({ url, key, method: "tools/call", params: { name: tool, arguments: toolArguments } }, toolCallResultSchema),
  };
}
