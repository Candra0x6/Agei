import type { Pricing } from "./dto";
import { TOKENS } from "./constants";
import { type ActionGraph, nodesOfType } from "./graph";
import { parseQusdc } from "./money";
import { parseNodeConfig } from "./node-config";
import type { Address, JsonSchema } from "./primitives";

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
