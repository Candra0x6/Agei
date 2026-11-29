import type { ActionGraph } from "./graph";

export function walletInsightGraph(): ActionGraph {
  const resultFields = (verdict: string) => [
    { name: "address", value: "{{trigger.address}}" },
    { name: "qusdc", value: "{{wallet.output.balances.QUSDC.formatted}}" },
    { name: "qie", value: "{{wallet.output.balances.QIE.formatted}}" },
    { name: "verdict", value: verdict },
  ];
  return {
    schemaVersion: 1,
    nodes: [
      {
        id: "trigger",
        type: "trigger",
        position: { x: 0, y: 160 },
        config: {
          inputs: [{ name: "address", type: "address", required: true, description: "Wallet address to inspect" }],
        },
      },
      {
        id: "payment",
        type: "x402_payment",
        position: { x: 280, y: 160 },
        config: { amount: "0.01", token: "QUSDC", payTo: "owner", description: "Wallet insight, per call" },
      },
      {
        id: "wallet",
        type: "qie_wallet",
        position: { x: 560, y: 160 },
        config: { address: "{{trigger.address}}", tokens: ["QIE", "QUSDC", "WQIE"] },
      },
      {
        id: "check",
        type: "condition",
        position: { x: 840, y: 160 },
        config: { left: "{{wallet.output.balances.QUSDC.raw}}", operator: "gt", right: "0" },
      },
      {
        id: "respond_yes",
        type: "respond",
        position: { x: 1120, y: 60 },
        config: { fields: resultFields("Active wallet: holds QUSDC") },
      },
      {
        id: "respond_no",
        type: "respond",
        position: { x: 1120, y: 260 },
        config: { fields: resultFields("No QUSDC found in this wallet") },
      },
    ],
    edges: [
      { id: "e_trigger_payment", source: "trigger", sourceHandle: "out", target: "payment", targetHandle: "in" },
      { id: "e_payment_wallet", source: "payment", sourceHandle: "out", target: "wallet", targetHandle: "in" },
      { id: "e_wallet_check", source: "wallet", sourceHandle: "out", target: "check", targetHandle: "in" },
      { id: "e_check_yes", source: "check", sourceHandle: "true", target: "respond_yes", targetHandle: "in" },
      { id: "e_check_no", source: "check", sourceHandle: "false", target: "respond_no", targetHandle: "in" },
    ],
  };
}

export function qieNameResolverGraph(): ActionGraph {
  return {
    schemaVersion: 1,
    nodes: [
      {
        id: "trigger",
        type: "trigger",
        position: { x: 0, y: 120 },
        config: { inputs: [{ name: "name", type: "string", required: true, description: "A .qie name, such as alice.qie" }] },
      },
      {
        id: "lookup",
        type: "qie_id",
        position: { x: 280, y: 120 },
        config: { name: "{{trigger.name}}" },
      },
      {
        id: "balances",
        type: "qie_wallet",
        position: { x: 560, y: 120 },
        config: { address: "{{lookup.output.address}}", tokens: ["QIE", "QUSDC"] },
      },
      {
        id: "respond",
        type: "respond",
        position: { x: 840, y: 120 },
        config: {
          fields: [
            { name: "name", value: "{{lookup.output.name}}" },
            { name: "address", value: "{{lookup.output.address}}" },
            { name: "registered", value: "{{lookup.output.registered}}" },
          ],
        },
      },
    ],
    edges: [
      { id: "e_trigger_lookup", source: "trigger", sourceHandle: "out", target: "lookup", targetHandle: "in" },
      { id: "e_lookup_balances", source: "lookup", sourceHandle: "out", target: "balances", targetHandle: "in" },
      { id: "e_balances_respond", source: "balances", sourceHandle: "out", target: "respond", targetHandle: "in" },
    ],
  };
}

export function payInvoiceGraph(): ActionGraph {
  return {
    schemaVersion: 1,
    nodes: [
      {
        id: "trigger",
        type: "trigger",
        position: { x: 0, y: 120 },
        config: {
          inputs: [
            { name: "to", type: "address", required: true, description: "Recipient address" },
            { name: "amount", type: "string", required: true, description: "Amount in QUSDC, for example 0.03" },
          ],
        },
      },
      {
        id: "pay",
        type: "qusdc_transfer",
        position: { x: 280, y: 120 },
        config: { to: "{{trigger.to}}", amount: "{{trigger.amount}}" },
      },
      {
        id: "respond",
        type: "respond",
        position: { x: 560, y: 120 },
        config: {
          fields: [
            { name: "status", value: "{{pay.output.status}}" },
            { name: "transaction", value: "{{pay.output.transaction}}" },
            { name: "recipient", value: "{{pay.output.recipient}}" },
          ],
        },
      },
    ],
    edges: [
      { id: "e_trigger_pay", source: "trigger", sourceHandle: "out", target: "pay", targetHandle: "in" },
      { id: "e_pay_respond", source: "pay", sourceHandle: "out", target: "respond", targetHandle: "in" },
    ],
  };
}

export function swapToQieGraph(): ActionGraph {
  return {
    schemaVersion: 1,
    nodes: [
      {
        id: "trigger",
        type: "trigger",
        position: { x: 0, y: 120 },
        config: {
          inputs: [{ name: "amount", type: "string", required: true, description: "QUSDC to swap, for example 0.05" }],
        },
      },
      {
        id: "swap",
        type: "qiedex_swap",
        position: { x: 280, y: 120 },
        config: { tokenIn: "QUSDC", tokenOut: "WQIE", amountIn: "{{trigger.amount}}", slippageBps: 50 },
      },
      {
        id: "respond",
        type: "respond",
        position: { x: 560, y: 120 },
        config: {
          fields: [
            { name: "status", value: "{{swap.output.status}}" },
            { name: "transaction", value: "{{swap.output.transaction}}" },
            { name: "received", value: "{{swap.output.amountOut.formatted}}" },
          ],
        },
      },
    ],
    edges: [
      { id: "e_trigger_swap", source: "trigger", sourceHandle: "out", target: "swap", targetHandle: "in" },
      { id: "e_swap_respond", source: "swap", sourceHandle: "out", target: "respond", targetHandle: "in" },
    ],
  };
}

export type StarterAction = {
  id: "wallet_insight" | "pay_invoice" | "swap_to_qie";
  name: string;
  slug: string;
  description: string;
  graph: () => ActionGraph;
};

export const STARTER_ACTIONS: readonly StarterAction[] = [
  {
    id: "pay_invoice",
    name: "Pay invoice",
    slug: "pay-invoice",
    description: "Sends QUSDC to a recipient from your wallet, inside the agent's limits.",
    graph: payInvoiceGraph,
  },
  {
    id: "swap_to_qie",
    name: "Swap to QIE",
    slug: "swap-to-qie",
    description: "Swaps QUSDC for WQIE on QIEDEX, inside the agent's limits.",
    graph: swapToQieGraph,
  },
  {
    id: "wallet_insight",
    name: "Wallet Insight",
    slug: "wallet-insight",
    description: "Reads the QIE, QUSDC and WQIE balances of a wallet and says whether it holds QUSDC.",
    graph: walletInsightGraph,
  },
];
