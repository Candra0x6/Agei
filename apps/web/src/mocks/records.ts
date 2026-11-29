import {
  type Action,
  type ActionGraph,
  type ActionRequirements,
  type ActionSummary,
  type ActionVersion,
  type Address,
  type AgentGrantParams,
  formatQusdcCompact,
  type IntegrationId,
  integrationForNode,
  isWriteNode,
  type JsonSchema,
  MOCK_STUDIO_ORIGIN,
  nodesOfType,
  parseNodeConfig,
  parseQusdc,
  type Pricing,
  type TemplateKind,
  TOKENS,
  toolNameFromSlug,
  tryParseQusdc,
  CHAIN,
} from "@/lib/contracts";
import { isoAt } from "./time";
import { newId } from "./ids";
import type { MockWorld } from "./state";

const DAY_MS = 86_400_000;

export function pricingFromGraph(graph: ActionGraph, owner: Address): Pricing | null {
  const payment = nodesOfType(graph, "x402_payment")[0];
  if (!payment) {
    return null;
  }
  const parsed = parseNodeConfig("x402_payment", payment.config);
  if (!parsed.ok) {
    return null;
  }
  const payTo = parsed.data.payTo === "owner" ? owner : parsed.data.payTo.toLowerCase();
  return {
    token: TOKENS.QUSDC.address,
    amountAtomic: parseQusdc(parsed.data.amount).toString(),
    payTo: payTo as Address,
  };
}

export function inputSchemaFromGraph(graph: ActionGraph): JsonSchema {
  const trigger = nodesOfType(graph, "trigger")[0];
  const parsed = trigger ? parseNodeConfig("trigger", trigger.config) : null;
  const inputs = parsed && parsed.ok ? parsed.data.inputs : [];
  const properties: Record<string, JsonSchema> = {};
  for (const input of inputs) {
    const type = input.type === "address" ? "string" : input.type;
    properties[input.name] = {
      type,
      description: input.description,
      ...(input.type === "address" ? { pattern: "^0x[0-9a-fA-F]{40}$" } : {}),
    };
  }
  return {
    type: "object",
    properties,
    required: inputs.filter((input) => input.required).map((input) => input.name),
    additionalProperties: false,
  };
}

export function outputShapeFromGraph(graph: ActionGraph): JsonSchema {
  const properties: Record<string, JsonSchema> = {};
  for (const node of nodesOfType(graph, "respond")) {
    const parsed = parseNodeConfig("respond", node.config);
    if (parsed.ok) {
      for (const field of parsed.data.fields) {
        properties[field.name] = { type: "string" };
      }
    }
  }
  return { type: "object", properties, additionalProperties: true };
}

export function endpointsFor(owner: Address, slug: string): ActionVersion["endpoints"] {
  const base = `${MOCK_STUDIO_ORIGIN}/api`;
  return {
    mcp: `${base}/mcp/${owner}`,
    rest: `${base}/a/${owner}/${slug}`,
  };
}

export function requirementsFromGraph(graph: ActionGraph): ActionRequirements {
  const templates = new Set<TemplateKind>();
  const integrations = new Set<IntegrationId>();
  let maxSpend: bigint | null = null;
  let unknownAmount = false;
  for (const node of graph.nodes) {
    const integration = integrationForNode(node.type);
    if (integration !== null) {
      integrations.add(integration);
    }
    if (!isWriteNode(node.type)) {
      continue;
    }
    templates.add(node.type === "qiedex_swap" ? "swap" : "transfer");
    const raw = node.type === "qiedex_swap" ? node.config.amountIn : node.type === "x402_call" ? node.config.maxAmount : node.config.amount;
    const parsed = typeof raw === "string" ? tryParseQusdc(raw) : null;
    if (parsed === null) {
      unknownAmount = true;
    } else {
      maxSpend = (maxSpend ?? 0n) + parsed;
    }
  }
  return {
    templates: [...templates],
    integrations: [...integrations],
    paid: nodesOfType(graph, "x402_payment").length > 0,
    moves: graph.nodes.some((node) => isWriteNode(node.type)) ? "funds" : "nothing",
    maxSpendAtomic: unknownAmount || maxSpend === null ? null : maxSpend.toString(),
  };
}

export function priceLine(pricing: Pricing | null): string {
  if (!pricing) {
    return "Price: free.";
  }
  return `Price: ${formatQusdcCompact(pricing.amountAtomic)} QUSDC per call on ${CHAIN.caip2}. Requires an x402 payment signed against the AgeiGate.`;
}

export function toolDescriptionFor(version: ActionVersion, description: string, grant: AgentGrantParams): string {
  const lead = description.trim() === "" ? `Runs the ${version.toolName} action.` : description.trim();
  const { requirements } = version;
  const per = formatQusdcCompact(grant.perTxLimit);
  const period = formatQusdcCompact(grant.periodLimit);
  const lines = [lead, ""];
  if (requirements.moves === "funds") {
    const verbs: string[] = [];
    if (requirements.templates.includes("transfer")) {
      verbs.push(`Transfers up to ${per} QUSDC per call, ${period} per day, to approved recipients only.`);
    }
    if (requirements.templates.includes("swap")) {
      verbs.push(`Swaps up to ${per} QUSDC to WQIE per call, ${period} per day.`);
    }
    lines.push(`Moves funds: yes. ${verbs.join(" ")}`);
    lines.push('Approval: calls above the cap return status "pending_approval"; check it with agei_check_approval.');
  } else {
    lines.push("Moves funds: no.");
  }
  lines.push("Price: free.");
  return lines.join("\n");
}

export function createActionRecord(
  world: MockWorld,
  args: { owner: Address; name: string; description: string; slug: string; graph: ActionGraph; nowMs: number },
): Action {
  const timestamp = isoAt(args.nowMs);
  const action: Action = {
    id: newId(world, "act"),
    slug: args.slug,
    name: args.name,
    status: "draft",
    executionCount: 0,
    revenueAtomic24h: "0",
    pricing: pricingFromGraph(args.graph, args.owner),
    updatedAt: timestamp,
    description: args.description,
    ownerAddress: args.owner,
    draftGraph: args.graph,
    revision: 1,
    createdAt: timestamp,
    publishedVersion: null,
  };
  world.actions.push(action);
  return action;
}

export function publishAction(world: MockWorld, action: Action, nowMs: number): ActionVersion {
  const previous = world.versions.filter((version) => version.actionId === action.id);
  const versionNumber = previous.length + 1;
  const graph = structuredClone(action.draftGraph);
  const version: ActionVersion = {
    id: newId(world, "ver"),
    actionId: action.id,
    version: versionNumber,
    graph,
    inputSchema: inputSchemaFromGraph(graph),
    outputShape: outputShapeFromGraph(graph),
    pricing: pricingFromGraph(graph, action.ownerAddress),
    toolName: toolNameFromSlug(action.slug),
    publishedAt: isoAt(nowMs),
    requirements: requirementsFromGraph(graph),
    endpoints: endpointsFor(action.ownerAddress, action.slug),
  };
  world.versions.push(version);
  action.status = "published";
  action.pricing = version.pricing;
  action.publishedVersion = { id: version.id, version: versionNumber, publishedAt: version.publishedAt };
  action.updatedAt = isoAt(nowMs);
  return version;
}

export function latestVersion(world: MockWorld, actionId: string): ActionVersion | undefined {
  return world.versions
    .filter((version) => version.actionId === actionId)
    .sort((left, right) => right.version - left.version)[0];
}

export function summarizeAction(world: MockWorld, action: Action, nowMs: number): ActionSummary {
  const calls = world.executions.filter((execution) => execution.actionId === action.id && execution.caller !== "test");
  const since = nowMs - DAY_MS;
  const revenue = world.executions
    .filter(
      (execution) =>
        execution.actionId === action.id &&
        execution.payment?.status === "settled" &&
        Date.parse(execution.startedAt) >= since,
    )
    .reduce((total, execution) => total + BigInt(execution.payment?.amountAtomic ?? "0"), 0n);
  return {
    id: action.id,
    slug: action.slug,
    name: action.name,
    status: action.status,
    executionCount: calls.length,
    revenueAtomic24h: revenue.toString(),
    pricing: action.pricing,
    updatedAt: action.updatedAt,
  };
}
