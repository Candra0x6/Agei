import { z } from "zod";
import { type NodeType, nodeTypeSchema } from "./graph";
import { addressSchema, isoSchema } from "./primitives";

export const INTEGRATION_IDS = ["qie_wallet", "qusdc", "qiedex", "qie_id", "http_x402"] as const;
export type IntegrationId = (typeof INTEGRATION_IDS)[number];
export const integrationIdSchema = z.enum(INTEGRATION_IDS);

export const integrationDescriptorSchema = z.object({
  id: integrationIdSchema,
  name: z.string(),
  tagline: z.string(),
  depth: z.enum(["real", "thin"]),
  connect: z.object({
    kind: z.enum(["wallet", "allowance", "toggle"]),
    requires: z.array(integrationIdSchema),
    helper: z.string(),
  }),
  nodes: z.array(nodeTypeSchema),
  moves: z.enum(["nothing", "funds"]),
});

export const integrationStatusSchema = z.enum(["connected", "needs_action", "not_connected"]);

export const integrationViewSchema = integrationDescriptorSchema.extend({
  status: integrationStatusSchema,
  reason: z.string().optional(),
  connectedAt: isoSchema.optional(),
  detail: z
    .object({
      address: addressSchema.optional(),
      allowanceAtomic: z.string().regex(/^\d+$/).optional(),
    })
    .optional(),
});

export const COMING_SOON_CATEGORIES = ["lending", "oracle", "bridge", "staking", "payments", "banking"] as const;

export const comingSoonSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: z.enum(COMING_SOON_CATEGORIES),
});

export type IntegrationDescriptor = z.infer<typeof integrationDescriptorSchema>;
export type IntegrationStatus = z.infer<typeof integrationStatusSchema>;
export type IntegrationView = z.infer<typeof integrationViewSchema>;
export type ComingSoon = z.infer<typeof comingSoonSchema>;

export type IntegrationsListing = { integrations: IntegrationView[]; comingSoon: ComingSoon[] };

export const INTEGRATIONS: readonly IntegrationDescriptor[] = [
  {
    id: "qie_wallet",
    name: "QIE Wallet",
    tagline: "Your wallet as signer and identity, plus balance reads.",
    depth: "thin",
    connect: {
      kind: "wallet",
      requires: [],
      helper: "Connect your QIE Wallet on the QIE network and sign in. No funds move.",
    },
    nodes: ["qie_wallet"],
    moves: "nothing",
  },
  {
    id: "qusdc",
    name: "QUSDC",
    tagline: "Send QUSDC from your wallet, inside limits you set.",
    depth: "real",
    connect: {
      kind: "allowance",
      requires: ["qie_wallet"],
      helper: "You approve a QUSDC allowance for the Gate. Your funds stay in your wallet and the allowance is the hard ceiling.",
    },
    nodes: ["qusdc_transfer"],
    moves: "funds",
  },
  {
    id: "qiedex",
    name: "QIEDEX",
    tagline: "Quote and swap QUSDC to WQIE on the QIEDEX pool.",
    depth: "real",
    connect: {
      kind: "toggle",
      requires: ["qusdc"],
      helper: "Swaps spend QUSDC from your allowance. The output is WQIE, wrapped QIE, and it goes to your wallet.",
    },
    nodes: ["qiedex_quote", "qiedex_swap"],
    moves: "funds",
  },
  {
    id: "qie_id",
    name: "QIE ID",
    tagline: "Resolve .qie names to addresses.",
    depth: "thin",
    connect: {
      kind: "toggle",
      requires: ["qie_wallet"],
      helper: "Read-only lookups. Trust Score is not available on QIE yet.",
    },
    nodes: ["qie_id"],
    moves: "nothing",
  },
  {
    id: "http_x402",
    name: "HTTP and x402",
    tagline: "Call APIs, charge for your actions, or pay APIs that speak qie-gate.",
    depth: "real",
    connect: {
      kind: "toggle",
      requires: ["qie_wallet"],
      helper: "Calls public HTTPS APIs. Paying an API works only with APIs that speak the qie-gate scheme.",
    },
    nodes: ["api_request", "x402_payment", "x402_call"],
    moves: "funds",
  },
];

export const INTEGRATION_BY_ID: Record<IntegrationId, IntegrationDescriptor> = Object.fromEntries(
  INTEGRATIONS.map((integration) => [integration.id, integration]),
) as Record<IntegrationId, IntegrationDescriptor>;

export const COMING_SOON: readonly ComingSoon[] = [
  { id: "qielend", name: "QIELend", category: "lending" },
  { id: "qie_oracle", name: "QIE Oracle", category: "oracle" },
  { id: "qie_bridge", name: "QIE Bridge", category: "bridge" },
  { id: "qiedex_staking", name: "QIEDEX Staking", category: "staking" },
  { id: "payment_apis", name: "Payment APIs", category: "payments" },
  { id: "banking_apis", name: "Banking APIs", category: "banking" },
];

export function integrationForNode(type: NodeType): IntegrationId | null {
  const found = INTEGRATIONS.find((integration) => integration.nodes.includes(type));
  return found ? found.id : null;
}

export function missingRequirements(id: IntegrationId, connected: readonly IntegrationId[]): IntegrationId[] {
  return INTEGRATION_BY_ID[id].connect.requires.filter((required) => !connected.includes(required));
}

export function requirementHint(missing: IntegrationId): string {
  return missing === "qie_wallet" ? "Connect your wallet first" : `Connect ${INTEGRATION_BY_ID[missing].name} first`;
}

export function connectedIntegrationIds(views: readonly IntegrationView[]): IntegrationId[] {
  return views.filter((view) => view.status === "connected").map((view) => view.id);
}
