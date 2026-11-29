import {
  type ErrorCode,
  explorerTxUrl,
  formatQusdcCompact,
  type Hex,
  isAddress,
  isErrorCode,
  isPortError,
  PortError,
  shortAddress,
  toAddress,
  type ToolCallResult,
} from "@agei/shared";
import { z } from "zod";
import { authenticateAgentKey, readBearer } from "../agents/keys";
import type { AgentRow } from "../agents/repo";
import { permissionsOfRow } from "../agents/service";
import { getApprovalForAgent } from "../approvals/service";
import { errorBody, errorResponse, json, MAX_BODY_BYTES, rateLimit, rateLimitKey, readJson, stringify } from "../http";
import { appBaseUrl } from "../http/base-url";
import { runLive, type RunLiveResult } from "../runtime/run-action";
import { loadAgentActions, publicTool, sortTools, toolsForAgent } from "./tools";

export const MCP_BODY_LIMIT = 256 * 1024;
export const MCP_CALLS_PER_MINUTE = 60;

const LATEST_PROTOCOL = "2025-06-18";
const SUPPORTED_PROTOCOLS: readonly string[] = ["2026-07-28", "2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const SERVER_INFO = { name: "agei", title: "Agei", version: "0.3.0" };

const rpcRequest = z.object({
  jsonrpc: z.literal("2.0"),
  id: z.union([z.string(), z.number()]).nullable().optional(),
  method: z.string(),
  params: z.record(z.string(), z.unknown()).optional(),
});

type RpcId = string | number | null;

function rpcResult(id: RpcId, result: unknown) {
  return { jsonrpc: "2.0" as const, id, result };
}

function rpcError(id: RpcId, code: number, message: string) {
  return { jsonrpc: "2.0" as const, id, error: { code, message } };
}

function toolError(code: ErrorCode, message: string, extra: Record<string, unknown> = {}): ToolCallResult {
  return {
    isError: true,
    content: [{ type: "text", text: message }],
    structuredContent: { error: { code, message, ...extra } },
  };
}

function movedTransaction(output: unknown): Hex | null {
  if (typeof output === "object" && output !== null && !Array.isArray(output)) {
    const transaction = Object.fromEntries(Object.entries(output)).transaction;
    if (typeof transaction === "string" && /^0x[0-9a-fA-F]{64}$/.test(transaction)) {
      return transaction as Hex;
    }
  }
  return null;
}

async function resultOf(agent: AgentRow, name: string, run: RunLiveResult): Promise<ToolCallResult> {
  const { result } = run;
  if (result.status === "pending_approval") {
    const approval = result.approvalId === undefined ? null : await getApprovalForAgent(agent.id, result.approvalId);
    const summary = approval?.summary.title ?? "Waiting for the owner to approve";
    return {
      isError: false,
      content: [{ type: "text", text: `${summary}. Waiting for the owner to approve. Check it with agei_check_approval.` }],
      structuredContent: {
        status: "pending_approval",
        approvalId: result.approvalId ?? "",
        summary,
        expiresAt: approval?.expiresAt ?? "",
      },
    };
  }
  if (result.status === "payment_required") {
    return toolError("payment_required", "This action is paid and cannot be called through MCP yet.");
  }
  if (result.status === "failed") {
    const code = result.error?.code ?? "internal_error";
    return toolError(code, result.error?.message ?? "The action failed.", {
      ...(code === "settlement_pending" && run.txHash !== null ? { transaction: run.txHash } : {}),
    });
  }
  const transaction = movedTransaction(result.output);
  const base =
    typeof result.output === "object" && result.output !== null && !Array.isArray(result.output)
      ? Object.fromEntries(Object.entries(result.output))
      : { result: result.output ?? null };
  return {
    isError: false,
    content: [
      {
        type: "text",
        text:
          transaction === null
            ? `${name} finished.`
            : `${name} finished and moved funds. Transaction ${shortAddress(transaction, 10, 6)}.`,
      },
    ],
    structuredContent:
      transaction === null ? base : { ...base, transaction, explorerUrl: explorerTxUrl(transaction) },
  };
}

function permissionsText(permissions: Awaited<ReturnType<typeof permissionsOfRow>>): string {
  const grant = permissions.agent.grant;
  const expires = grant.expiresAt === 0 ? "never" : new Date(grant.expiresAt * 1000).toISOString();
  const units = (value: string) => formatQusdcCompact(value);
  return [
    `Status: ${permissions.agent.status}.`,
    `Per call: ${units(grant.perTxLimit)} QUSDC. Per period: ${units(grant.periodLimit)} QUSDC.`,
    `Remaining in this period: ${units(permissions.remainingInWindowAtomic)} QUSDC.`,
    `Expires: ${expires}.`,
    `Recipients: ${
      grant.recipientAllowlistOn
        ? grant.recipients.map((address) => shortAddress(address)).join(", ") || "none"
        : "any"
    }.`,
    `Open approvals: ${permissions.openApprovals}.`,
  ].join(" ");
}

async function callTool(agent: AgentRow, name: string, args: unknown, baseUrl: string): Promise<ToolCallResult> {
  if (name === "agei_get_permissions") {
    const permissions = await permissionsOfRow(agent, baseUrl);
    return { isError: false, content: [{ type: "text", text: permissionsText(permissions) }], structuredContent: permissions };
  }
  if (name === "agei_check_approval") {
    const id = typeof args === "object" && args !== null ? Object.fromEntries(Object.entries(args)).approvalId : undefined;
    if (typeof id !== "string" || id === "") {
      return toolError("validation_failed", "approvalId is required.");
    }
    const approval = await getApprovalForAgent(agent.id, id);
    if (approval === null) {
      return toolError("not_found", "No approval with that id belongs to this agent.");
    }
    return {
      isError: false,
      content: [{ type: "text", text: `${approval.summary.title}: ${approval.status}.` }],
      structuredContent: {
        status: approval.status,
        transaction: approval.txHash,
        errorCode: approval.errorCode,
        expiresAt: approval.expiresAt,
      },
    };
  }
  const callable = (await loadAgentActions(agent, { includePaused: true })).find((entry) => entry.tool.name === name);
  if (callable === undefined) {
    return toolError("not_found", `This server has no tool called "${name}" for this key.`);
  }
  if (callable.action.status === "paused") {
    return toolError("action_paused", "The publisher paused this action.");
  }
  if (args !== undefined && (typeof args !== "object" || args === null || Array.isArray(args))) {
    return toolError("validation_failed", "The arguments must be a JSON object.");
  }
  const properties = (callable.tool.inputSchema.properties ?? {}) as Record<string, unknown>;
  const unknown = Object.keys(args ?? {}).filter((key) => !(key in properties));
  if (unknown.length > 0) {
    return toolError("validation_failed", `Unknown argument: ${unknown[0]}.`);
  }
  const run = await runLive({
    ownerAddress: agent.ownerAddress,
    action: callable.action,
    version: callable.version,
    agent,
    caller: "mcp",
    input: args ?? {},
  });
  return resultOf(agent, callable.tool.title, run);
}

async function dispatch(agent: AgentRow, message: z.infer<typeof rpcRequest>, baseUrl: string) {
  const id: RpcId = message.id ?? null;
  const params = message.params ?? {};
  switch (message.method) {
    case "initialize": {
      const requested = typeof params.protocolVersion === "string" ? params.protocolVersion : "";
      return rpcResult(id, {
        protocolVersion: SUPPORTED_PROTOCOLS.includes(requested) ? requested : LATEST_PROTOCOL,
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions:
          "Agei tools for one agent. Moving funds is limited by the owner's on-chain permission. Calls above the cap return pending_approval; check them with agei_check_approval.",
      });
    }
    case "ping":
      return rpcResult(id, {});
    case "tools/list": {
      const tools = await toolsForAgent(agent);
      return rpcResult(id, {
        tools: sortTools(tools).map((tool) => ({ ...publicTool(tool), inputSchema: tool.inputSchema })),
        ttlMs: 0,
        cacheScope: "private",
      });
    }
    case "tools/call": {
      const name = params.name;
      if (typeof name !== "string" || name === "") {
        return rpcError(id, -32602, "tools/call needs a tool name.");
      }
      try {
        return rpcResult(id, await callTool(agent, name, params.arguments, baseUrl));
      } catch (error) {
        if (isPortError(error)) {
          return rpcResult(id, toolError(isErrorCode(error.code) ? error.code : "internal_error", error.message));
        }
        console.error(`[agei] mcp tool failed: ${error instanceof Error ? error.message : "unknown"}`);
        return rpcResult(id, toolError("internal_error", "Something went wrong on our side. Try again in a moment."));
      }
    }
    default:
      return rpcError(id, -32601, `Method not found: ${message.method}`);
  }
}

function notAllowed(): Response {
  return new Response(stringify(errorBody("validation_failed", "This endpoint only accepts POST.")), {
    status: 405,
    headers: { allow: "POST", "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

export function mcpMethodNotAllowed(): Response {
  return notAllowed();
}

function unauthorized(error: PortError): Response {
  return json(errorBody("unauthorized", error.message), 401, { "www-authenticate": 'Bearer realm="agei"' });
}

export async function handleMcp(request: Request, ownerKey: string): Promise<Response> {
  try {
    if (!isAddress(ownerKey)) {
      throw new PortError("not_found", "There is no MCP endpoint at this address.");
    }
    rateLimit(request, "mcp-ip", 300, 60_000);
    const bearer = readBearer(request);
    if (bearer === null) {
      return unauthorized(new PortError("unauthorized", "Send the agent key as a Bearer token."));
    }
    let agent: AgentRow;
    try {
      agent = await authenticateAgentKey(bearer, toAddress(ownerKey));
    } catch (error) {
      if (isPortError(error) && error.code === "unauthorized") {
        return unauthorized(error);
      }
      throw error;
    }
    rateLimitKey(`mcp-key:${agent.id}`, MCP_CALLS_PER_MINUTE, 60_000);
    const body = await readJson(request, Math.min(MCP_BODY_LIMIT, MAX_BODY_BYTES));
    const baseUrl = appBaseUrl(request);
    const messages = Array.isArray(body) ? body : [body];
    if (messages.length === 0 || messages.length > 20) {
      return json(rpcError(null, -32600, "Send one JSON-RPC message or a batch of up to 20."), 400);
    }
    const replies: unknown[] = [];
    for (const raw of messages) {
      const parsed = rpcRequest.safeParse(raw);
      if (!parsed.success) {
        replies.push(rpcError(null, -32600, "That is not a valid JSON-RPC 2.0 message."));
        continue;
      }
      const message = parsed.data;
      if (message.id === undefined) {
        continue;
      }
      replies.push(await dispatch(agent, message, baseUrl));
    }
    if (replies.length === 0) {
      return new Response(null, { status: 202, headers: { "cache-control": "no-store" } });
    }
    return json(Array.isArray(body) ? replies : replies[0]);
  } catch (error) {
    return errorResponse(error);
  }
}
