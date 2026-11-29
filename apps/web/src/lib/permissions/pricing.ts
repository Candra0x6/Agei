import { type ActionGraph, type Address, nodesOfType, parseNodeConfig, toAddress, tryParseQusdc } from "@/lib/contracts";

export type GraphPricing =
  | { kind: "free" }
  | {
      kind: "paid";
      nodeId: string;
      amountAtomic: bigint;
      payTo: Address;
      payToIsOwner: boolean;
      description: string | undefined;
    }
  | { kind: "invalid"; nodeId: string; message: string };

export function pricingOfGraph(graph: ActionGraph, ownerAddress: Address): GraphPricing {
  const node = nodesOfType(graph, "x402_payment")[0];
  if (!node) {
    return { kind: "free" };
  }
  const parsed = parseNodeConfig("x402_payment", node.config);
  if (!parsed.ok) {
    const first = parsed.issues[0];
    return {
      kind: "invalid",
      nodeId: node.id,
      message: first ? `${first.path} ${first.message}`.trim() : "The payment node is not configured correctly.",
    };
  }
  const amountAtomic = tryParseQusdc(parsed.data.amount);
  if (amountAtomic === null || amountAtomic <= 0n) {
    return { kind: "invalid", nodeId: node.id, message: "The price must be a QUSDC amount above 0." };
  }
  const payToIsOwner = parsed.data.payTo === "owner";
  return {
    kind: "paid",
    nodeId: node.id,
    amountAtomic,
    payTo: payToIsOwner ? ownerAddress : toAddress(parsed.data.payTo),
    payToIsOwner,
    description: parsed.data.description,
  };
}
