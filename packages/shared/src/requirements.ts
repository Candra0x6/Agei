import type { TemplateKind } from "./agents";
import type { ActionRequirements } from "./dto";
import { type ActionGraph, isWriteNode, nodesOfType } from "./graph";
import { INTEGRATION_IDS, type IntegrationId, integrationForNode } from "./integrations";
import { tryParseQusdc } from "./money";

const TEMPLATE_OF: Partial<Record<string, TemplateKind>> = {
  qusdc_transfer: "transfer",
  qiedex_swap: "swap",
  x402_call: "transfer",
};

const AMOUNT_KEY: Partial<Record<string, string>> = {
  qusdc_transfer: "amount",
  qiedex_swap: "amountIn",
  x402_call: "maxAmount",
};

export function requirementsOfGraph(graph: ActionGraph): ActionRequirements {
  const writes = graph.nodes.filter((node) => isWriteNode(node.type));
  const templates: TemplateKind[] = [];
  for (const node of writes) {
    const template = TEMPLATE_OF[node.type];
    if (template !== undefined && !templates.includes(template)) {
      templates.push(template);
    }
  }
  const used = new Set<IntegrationId>();
  for (const node of graph.nodes) {
    const integration = integrationForNode(node.type);
    if (integration !== null) {
      used.add(integration);
    }
  }
  const amounts = writes.flatMap((node): bigint[] => {
    const key = AMOUNT_KEY[node.type];
    const raw = key === undefined ? undefined : node.config[key];
    const parsed = typeof raw === "string" ? tryParseQusdc(raw) : null;
    return parsed === null ? [] : [parsed];
  });
  const largest = amounts.reduce<bigint | null>(
    (best, amount) => (best === null || amount > best ? amount : best),
    null,
  );
  return {
    templates,
    integrations: INTEGRATION_IDS.filter((id) => used.has(id)),
    paid: nodesOfType(graph, "x402_payment").length > 0,
    moves: writes.length > 0 ? "funds" : "nothing",
    maxSpendAtomic: largest === null ? null : largest.toString(),
  };
}
