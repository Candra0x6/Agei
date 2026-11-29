import {
  type ActionGraph,
  actionGraphSchema,
  type AgentGrantParams,
  type AgentTool,
  formatQusdcCompact,
  isWriteNode,
  type JsonSchema,
} from "@agei/shared";
import { and, eq, inArray } from "drizzle-orm";
import { grantParamsOf, type AgentRow } from "../agents/repo";
import { getDb } from "../db/client";
import { action, actionVersion } from "../db/schema";

export type ActionRow = typeof action.$inferSelect;
export type VersionRow = typeof actionVersion.$inferSelect;

export type ActionTool = AgentTool & { inputSchema: JsonSchema };

export type CallableAction = { action: ActionRow; version: VersionRow; graph: ActionGraph; tool: ActionTool };

export const BUILTIN_TOOLS: readonly ActionTool[] = [
  {
    name: "agei_check_approval",
    title: "Check an approval",
    description:
      "Returns the status of an approval request, its transaction hash and its error code.\n\nMoves funds: no.\nPrice: free.",
    inputSchema: {
      type: "object",
      properties: { approvalId: { type: "string", description: "The approvalId returned by a pending call." } },
      required: ["approvalId"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
  {
    name: "agei_get_permissions",
    title: "Get my permissions",
    description:
      "Returns this agent's caps, remaining budget, expiry, recipients and open approvals in plain words.\n\nMoves funds: no.\nPrice: free.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
];

function periodLabel(seconds: number): string {
  if (seconds === 86_400) {
    return "per day";
  }
  if (seconds % 3600 === 0) {
    return `per ${seconds / 3600} hours`;
  }
  return `per ${seconds} seconds`;
}

export function describeTool(row: ActionRow, version: VersionRow, grant: AgentGrantParams): string {
  const lead = row.description.trim() === "" ? `Runs the ${version.toolName} action.` : row.description.trim();
  const lines = [lead, ""];
  const requirements = version.requirements as { moves?: string; templates?: string[] };
  const per = formatQusdcCompact(grant.perTxLimit);
  const period = formatQusdcCompact(grant.periodLimit);
  if (requirements.moves === "funds") {
    const verbs: string[] = [];
    const templates = requirements.templates ?? [];
    if (templates.includes("transfer")) {
      verbs.push(
        `Transfers up to ${per} QUSDC per call, ${period} ${periodLabel(grant.periodSeconds)}, ${
          grant.recipientAllowlistOn ? "to approved recipients only" : "to any recipient"
        }.`,
      );
    }
    if (templates.includes("swap")) {
      verbs.push(`Swaps up to ${per} QUSDC to WQIE per call, ${period} ${periodLabel(grant.periodSeconds)}.`);
    }
    lines.push(`Moves funds: yes. ${verbs.join(" ")}`.trim());
    lines.push('Approval: calls above the cap return status "pending_approval"; check it with agei_check_approval.');
  } else {
    lines.push("Moves funds: no.");
  }
  lines.push("Price: free.");
  return lines.join("\n");
}

function annotationsFor(graph: ActionGraph): AgentTool["annotations"] {
  const moves = graph.nodes.some((node) => isWriteNode(node.type));
  return {
    readOnlyHint: !moves,
    destructiveHint: moves,
    idempotentHint: false,
    openWorldHint: graph.nodes.some((node) => node.type === "api_request" || node.type === "x402_call"),
  };
}

export async function loadAgentActions(agent: AgentRow, options: { includePaused: boolean }): Promise<CallableAction[]> {
  if (agent.allowedActionIds.length === 0) {
    return [];
  }
  const db = await getDb();
  const rows = await db
    .select({ action, version: actionVersion })
    .from(action)
    .innerJoin(actionVersion, eq(action.currentVersionId, actionVersion.id))
    .where(and(eq(action.ownerAddress, agent.ownerAddress), inArray(action.id, agent.allowedActionIds)));
  const grant = grantParamsOf(agent);
  const callable: CallableAction[] = [];
  for (const row of rows) {
    const visible = row.action.status === "published" || (options.includePaused && row.action.status === "paused");
    if (!visible || row.version.pricing !== null) {
      continue;
    }
    const graph = actionGraphSchema.safeParse(row.version.graph);
    if (!graph.success) {
      continue;
    }
    callable.push({
      action: row.action,
      version: row.version,
      graph: graph.data,
      tool: {
        name: row.version.toolName,
        title: row.action.name,
        description: describeTool(row.action, row.version, grant),
        inputSchema: row.version.inputSchema as JsonSchema,
        annotations: annotationsFor(graph.data),
      },
    });
  }
  return callable;
}

export function sortTools<T extends { name: string }>(tools: T[]): T[] {
  return [...tools].sort((left, right) => (left.name < right.name ? -1 : left.name > right.name ? 1 : 0));
}

export async function toolsForAgent(agent: AgentRow): Promise<ActionTool[]> {
  const generated = (await loadAgentActions(agent, { includePaused: false })).map((entry) => entry.tool);
  return sortTools([...generated, ...BUILTIN_TOOLS]);
}

export function publicTool(tool: ActionTool): AgentTool {
  return { name: tool.name, title: tool.title, description: tool.description, annotations: tool.annotations };
}
