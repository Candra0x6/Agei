import {
  type ActionGraph,
  type ActionRequirements,
  formatQusdcCompact,
  INTEGRATION_BY_ID,
  INTEGRATION_IDS,
  type IntegrationId,
  integrationForNode,
  isWriteNode,
  nodesOfType,
  type TemplateKind,
  tryParseQusdc,
} from "@/lib/contracts";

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

export type RequirementLine = { id: string; text: string; strong?: boolean };

const TEMPLATE_TEXT: Record<TemplateKind, string> = {
  transfer: "Send QUSDC from your wallet.",
  swap: "Swap QUSDC to WQIE.",
};

export function describeRequirements(requirements: ActionRequirements): RequirementLine[] {
  const lines: RequirementLine[] = [];
  if (requirements.integrations.length > 0) {
    lines.push({
      id: "integrations",
      text: `Uses ${requirements.integrations.map((id) => INTEGRATION_BY_ID[id].name).join(", ")}.`,
    });
  }
  for (const template of requirements.templates) {
    lines.push({ id: template, text: TEMPLATE_TEXT[template] });
  }
  if (requirements.moves === "funds") {
    lines.push({
      id: "moves",
      strong: true,
      text: "Moves funds. Your QUSDC stays in your wallet, and an agent can only spend inside the permissions you give it. Anything above its cap waits for your approval.",
    });
    if (requirements.maxSpendAtomic !== null) {
      lines.push({
        id: "max",
        text: `Largest amount set in this action: ${formatQusdcCompact(requirements.maxSpendAtomic)} QUSDC.`,
      });
    }
  } else {
    lines.push({ id: "moves", text: "Moves no funds. It only reads and answers." });
  }
  if (requirements.paid) {
    lines.push({ id: "paid", text: "Callers pay the price you set before anything runs." });
  }
  return lines;
}
