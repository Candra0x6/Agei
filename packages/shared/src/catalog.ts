import { z } from "zod";
import { type GraphNode, type NodeType, nodeTypeSchema } from "./graph";
import { type IntegrationId, integrationIdSchema } from "./integrations";
import { nodeConfigSchemas, nodeTitleOverride } from "./node-config";
import { type JsonSchema, jsonSchemaSchema } from "./primitives";

export const COMPONENT_CATEGORIES = ["core", "qie", "flow", "payments"] as const;
export type ComponentCategory = (typeof COMPONENT_CATEGORIES)[number];

export const UI_CONTROLS = ["text", "template", "select", "secret", "inputs-builder", "fields-builder"] as const;

export const uiHintSchema = z.object({
  label: z.string(),
  control: z.enum(UI_CONTROLS),
  placeholder: z.string().optional(),
  helper: z.string().optional(),
  disabled: z.boolean().optional(),
});

export const componentDescriptorSchema = z.object({
  type: nodeTypeSchema,
  name: z.string(),
  description: z.string(),
  category: z.enum(COMPONENT_CATEGORIES),
  priority: z.enum(["P0", "P1"]),
  available: z.boolean(),
  handles: z.object({
    inputs: z.array(z.literal("in")),
    outputs: z.array(z.enum(["out", "true", "false"])),
  }),
  needs: z.array(z.string()),
  permission: z.string().optional(),
  configSchema: jsonSchemaSchema,
  uiHints: z.record(z.string(), uiHintSchema),
  outputShape: jsonSchemaSchema,
  integration: integrationIdSchema.nullable(),
  moves: z.enum(["nothing", "funds"]),
  locked: integrationIdSchema.optional(),
});

export type UiHint = z.infer<typeof uiHintSchema>;
export type ComponentDescriptor = z.infer<typeof componentDescriptorSchema>;

type Prop = JsonSchema;

const text: Prop = { type: "string" };
const bool: Prop = { type: "boolean" };
const num: Prop = { type: "number" };

function obj(properties: Record<string, Prop>): JsonSchema {
  return { type: "object", properties, required: Object.keys(properties), additionalProperties: true };
}

const BALANCE_ENTRY = obj({ raw: text, formatted: text });

type DescriptorInput = Omit<ComponentDescriptor, "configSchema" | "available" | "handles" | "integration" | "moves" | "locked"> & {
  handles: ComponentDescriptor["handles"];
  integration?: IntegrationId;
  moves?: ComponentDescriptor["moves"];
};

function describe(input: DescriptorInput): ComponentDescriptor {
  return {
    ...input,
    integration: input.integration ?? null,
    moves: input.moves ?? "nothing",
    available: true,
    configSchema: z.toJSONSchema(nodeConfigSchemas[input.type], { io: "input", unrepresentable: "any" }),
  };
}

export const COMPONENTS: ComponentDescriptor[] = [
  describe({
    type: "trigger",
    name: "Trigger",
    description: "Starts the action and defines the inputs a caller sends.",
    category: "core",
    priority: "P0",
    handles: { inputs: [], outputs: ["out"] },
    needs: [],
    uiHints: {
      inputs: {
        label: "Inputs",
        control: "inputs-builder",
        helper: "Each input becomes {{trigger.name}} in the nodes that follow.",
      },
    },
    outputShape: { type: "object", description: "One property per declared input.", additionalProperties: true },
  }),
  describe({
    type: "respond",
    name: "Respond",
    description: "Ends a branch and sends the result back to the caller.",
    category: "core",
    priority: "P0",
    handles: { inputs: ["in"], outputs: [] },
    needs: [],
    uiHints: {
      fields: {
        label: "Result fields",
        control: "fields-builder",
        helper: "Each field becomes a key of the action result. Values can use templates.",
      },
    },
    outputShape: { type: "object", description: "The action result.", additionalProperties: true },
  }),
  describe({
    type: "qie_wallet",
    name: "QIE Wallet",
    description: "Reads the QIE, QUSDC and WQIE balances of any address.",
    category: "qie",
    priority: "P0",
    integration: "qie_wallet",
    handles: { inputs: ["in"], outputs: ["out"] },
    needs: ["RPC read"],
    uiHints: {
      address: {
        label: "Address",
        control: "template",
        placeholder: "{{trigger.address}}",
        helper: "A wallet address or a template that resolves to one.",
      },
      tokens: { label: "Tokens", control: "select", helper: "Only the official WQIE contract is read." },
    },
    outputShape: obj({
      address: text,
      balances: { type: "object", additionalProperties: BALANCE_ENTRY },
    }),
  }),
  describe({
    type: "qie_id",
    name: "QIE ID",
    description: "Looks up the address behind a .qie name.",
    category: "qie",
    priority: "P1",
    integration: "qie_id",
    handles: { inputs: ["in"], outputs: ["out"] },
    needs: ["RPC read"],
    uiHints: {
      name: { label: "Name", control: "template", placeholder: "alice.qie" },
      trustScore: {
        label: "Trust Score",
        control: "text",
        disabled: true,
        helper: "not available on QIE yet",
      },
    },
    outputShape: obj({
      name: text,
      address: { type: ["string", "null"] },
      registered: bool,
      trustScore: obj({ available: bool, reason: text }),
    }),
  }),
  describe({
    type: "api_request",
    name: "API Request",
    description: "Calls a public HTTPS API and returns what it answers.",
    category: "core",
    priority: "P0",
    integration: "http_x402",
    handles: { inputs: ["in"], outputs: ["out"] },
    needs: ["outbound HTTPS"],
    uiHints: {
      method: { label: "Method", control: "select" },
      url: { label: "URL", control: "template", placeholder: "https://api.example.com/v1/data" },
      headers: {
        label: "Headers",
        control: "fields-builder",
        helper: "Use {{secret.NAME}} for keys. Secret values are never shown.",
      },
      body: { label: "Body", control: "template" },
      responseType: { label: "Response type", control: "select" },
      timeoutMs: { label: "Timeout (ms)", control: "text", placeholder: "10000" },
    },
    outputShape: obj({ status: num, body: {} }),
  }),
  describe({
    type: "condition",
    name: "Condition",
    description: "Sends the run down the true or the false branch.",
    category: "flow",
    priority: "P0",
    handles: { inputs: ["in"], outputs: ["true", "false"] },
    needs: [],
    uiHints: {
      left: { label: "Value", control: "template", placeholder: "{{wallet.output.balances.QUSDC.raw}}" },
      operator: { label: "Operator", control: "select" },
      right: { label: "Compare with", control: "template", helper: "Not used by the exists operator." },
    },
    outputShape: obj({ result: bool }),
  }),
  describe({
    type: "x402_payment",
    name: "x402 Payment",
    description: "Charges the caller in QUSDC before anything else runs.",
    category: "payments",
    priority: "P0",
    integration: "http_x402",
    handles: { inputs: ["in"], outputs: ["out"] },
    needs: ["caller payment"],
    permission: "Callers authorize this payment with a signed intent that the Agei Gate checks.",
    uiHints: {
      amount: { label: "Price per call (QUSDC)", control: "text", placeholder: "0.01" },
      token: { label: "Token", control: "select", disabled: true, helper: "Payments are always in QUSDC." },
      payTo: { label: "Pay to", control: "select", helper: "The action owner, or another address." },
      description: { label: "Description", control: "text" },
    },
    outputShape: obj({ payer: text, amountAtomic: text, transaction: text, network: text }),
  }),
  describe({
    type: "qusdc_transfer",
    name: "QUSDC Transfer",
    description: "Sends QUSDC from your wallet through the Gate, only inside an agent's permissions.",
    category: "payments",
    priority: "P0",
    integration: "qusdc",
    moves: "funds",
    handles: { inputs: ["in"], outputs: ["out"] },
    needs: ["QUSDC allowance"],
    permission: "Moves QUSDC from your wallet through the Gate, only inside an agent's permissions.",
    uiHints: {
      to: { label: "Recipient", control: "template", placeholder: "{{trigger.to}}", helper: "An address or a template that resolves to one." },
      amount: { label: "Amount (QUSDC)", control: "template", placeholder: "0.05" },
    },
    outputShape: obj({ status: text, transaction: text, amountAtomic: text, recipient: text }),
  }),
  describe({
    type: "qiedex_quote",
    name: "QIEDEX Quote",
    description: "Asks the QIEDEX pool what a QUSDC to WQIE swap would return. Nothing is swapped.",
    category: "qie",
    priority: "P0",
    integration: "qiedex",
    handles: { inputs: ["in"], outputs: ["out"] },
    needs: ["RPC read"],
    uiHints: {
      tokenIn: { label: "Sell", control: "select", disabled: true, helper: "QUSDC only." },
      tokenOut: { label: "Buy", control: "select", disabled: true, helper: "WQIE, wrapped QIE." },
      amountIn: { label: "Amount (QUSDC)", control: "template", placeholder: "0.05" },
    },
    outputShape: obj({
      amountOut: BALANCE_ENTRY,
      minOut: BALANCE_ENTRY,
      feeBps: num,
      priceImpactBps: num,
      thinLiquidity: bool,
    }),
  }),
  describe({
    type: "qiedex_swap",
    name: "QIEDEX Swap",
    description: "Swaps QUSDC for WQIE on QIEDEX. The WQIE goes straight to your wallet.",
    category: "payments",
    priority: "P0",
    integration: "qiedex",
    moves: "funds",
    handles: { inputs: ["in"], outputs: ["out"] },
    needs: ["QUSDC allowance"],
    permission: "Moves QUSDC from your wallet through the Gate, only inside an agent's permissions.",
    uiHints: {
      tokenIn: { label: "Sell", control: "select", disabled: true, helper: "QUSDC only." },
      tokenOut: { label: "Buy", control: "select", disabled: true, helper: "WQIE, wrapped QIE." },
      amountIn: { label: "Amount (QUSDC)", control: "template", placeholder: "0.05" },
      slippageBps: { label: "Slippage (bps)", control: "text", placeholder: "50", helper: "50 is 0.5 percent. The most you can set here is 500." },
    },
    outputShape: obj({ status: text, transaction: text, amountInAtomic: text, amountOut: BALANCE_ENTRY }),
  }),
  describe({
    type: "x402_call",
    name: "Call paid API",
    description: "Calls an API and pays its x402 price in QUSDC, up to a maximum you set.",
    category: "payments",
    priority: "P0",
    integration: "http_x402",
    moves: "funds",
    handles: { inputs: ["in"], outputs: ["out"] },
    needs: ["QUSDC allowance", "outbound HTTPS"],
    permission: "Pays only APIs that speak the qie-gate scheme, inside an agent's permissions.",
    uiHints: {
      url: { label: "URL", control: "template", placeholder: "https://api.example.com/v1/data", helper: "Pays only APIs that speak the qie-gate scheme. Stock x402 servers are not payable." },
      method: { label: "Method", control: "select" },
      body: { label: "Body", control: "template" },
      maxAmount: { label: "Pay at most (QUSDC)", control: "text", placeholder: "0.05" },
    },
    outputShape: obj({ status: num, body: {}, paid: obj({ amountAtomic: text, transaction: text }) }),
  }),
];

export const COMPONENT_BY_TYPE: Record<NodeType, ComponentDescriptor> = Object.fromEntries(
  COMPONENTS.map((component) => [component.type, component]),
) as Record<NodeType, ComponentDescriptor>;

export function componentFor(type: NodeType): ComponentDescriptor {
  return COMPONENT_BY_TYPE[type];
}

export function nodeLabel(node: GraphNode): string {
  return nodeTitleOverride(node) ?? componentFor(node.type).name;
}

export function withLocks(
  components: readonly ComponentDescriptor[],
  connected: readonly IntegrationId[],
): ComponentDescriptor[] {
  return components.map((component) => {
    const { integration } = component;
    if (integration === null || connected.includes(integration)) {
      return { ...component, locked: undefined };
    }
    return { ...component, locked: integration };
  });
}

export function isUnlocked(component: ComponentDescriptor): boolean {
  return component.locked === undefined;
}
