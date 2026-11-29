import { z } from "zod";
import { executionViaSchema, templateKindSchema } from "./agents";
import { errorCodeSchema, type ErrorCode } from "./errors";
import { actionGraphSchema, nodeTypeSchema } from "./graph";
import { integrationIdSchema } from "./integrations";
import {
  addressSchema,
  atomicSchema,
  bytes32Schema,
  caip2Schema,
  hexSchema,
  isoSchema,
  jsonSchemaSchema,
  type Address,
  type Hex,
} from "./primitives";
import { nodeRunSchema } from "./trace";

export const pricingSchema = z.object({
  token: addressSchema,
  amountAtomic: atomicSchema,
  payTo: addressSchema,
});

export const actionStatusSchema = z.enum(["draft", "published", "paused"]);

export const actionSummarySchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  status: actionStatusSchema,
  executionCount: z.number().int().nonnegative(),
  revenueAtomic24h: atomicSchema,
  pricing: pricingSchema.nullable(),
  updatedAt: isoSchema,
});

export const actionVersionSummarySchema = z.object({
  id: z.string(),
  version: z.number().int().positive(),
  publishedAt: isoSchema,
});

export const actionSchema = actionSummarySchema.extend({
  description: z.string(),
  ownerAddress: addressSchema,
  draftGraph: actionGraphSchema,
  revision: z.number().int().nonnegative(),
  createdAt: isoSchema,
  publishedVersion: actionVersionSummarySchema.nullable(),
});

export const actionRequirementsSchema = z.object({
  templates: z.array(templateKindSchema),
  integrations: z.array(integrationIdSchema),
  paid: z.boolean(),
  moves: z.enum(["nothing", "funds"]),
  maxSpendAtomic: atomicSchema.nullable(),
});

export const actionVersionSchema = z.object({
  id: z.string(),
  actionId: z.string(),
  version: z.number().int().positive(),
  graph: actionGraphSchema,
  inputSchema: jsonSchemaSchema,
  outputShape: jsonSchemaSchema,
  pricing: pricingSchema.nullable(),
  toolName: z.string(),
  publishedAt: isoSchema,
  requirements: actionRequirementsSchema,
  endpoints: z.object({ mcp: z.string(), rest: z.string() }),
});

export const executionStatusSchema = z.enum([
  "succeeded",
  "failed",
  "payment_required",
  "settlement_pending",
  "pending_approval",
  "rejected",
]);
export const executionCallerSchema = z.enum(["test", "mcp", "rest"]);

export const executionSummarySchema = z.object({
  id: z.string(),
  actionId: z.string(),
  actionName: z.string(),
  startedAt: isoSchema,
  durationMs: z.number(),
  status: executionStatusSchema,
  caller: executionCallerSchema,
  paid: z.boolean(),
  amountAtomic: atomicSchema.nullable(),
  payer: addressSchema.nullable(),
  txHash: hexSchema.nullable(),
  errorCode: errorCodeSchema.nullable(),
  nodeTypes: z.array(nodeTypeSchema),
  agentId: z.string().nullable(),
  agentLabel: z.string().nullable(),
  via: executionViaSchema.nullable(),
  approvalId: z.string().nullable(),
  summary: z.string().nullable(),
});

export const paymentRecordSchema = z.object({
  status: z.enum(["settled", "pending", "failed", "simulated"]),
  amountAtomic: atomicSchema,
  payer: addressSchema,
  payTo: addressSchema,
  txHash: hexSchema.nullable(),
  resourceId: bytes32Schema,
  network: caip2Schema,
  blockNumber: z.number().nullable(),
});

export const executionDetailSchema = executionSummarySchema.extend({
  input: z.unknown(),
  output: z.unknown(),
  trace: z.array(nodeRunSchema),
  payment: paymentRecordSchema.nullable(),
});

export const analyticsSchema = z.object({
  calls: z.number().int().nonnegative(),
  successRate: z.number().min(0).max(1),
  revenueAtomic: atomicSchema,
  spentAtomic: atomicSchema,
  payers: z.number().int().nonnegative(),
  series: z.array(z.object({ date: z.string(), calls: z.number(), revenueAtomic: atomicSchema })),
  perAction: z.array(
    z.object({
      actionId: z.string(),
      name: z.string(),
      calls: z.number(),
      revenueAtomic: atomicSchema,
      successRate: z.number().min(0).max(1),
    }),
  ),
});

export type Pricing = z.infer<typeof pricingSchema>;
export type ActionStatus = z.infer<typeof actionStatusSchema>;
export type ActionSummary = z.infer<typeof actionSummarySchema>;
export type ActionVersionSummary = z.infer<typeof actionVersionSummarySchema>;
export type Action = z.infer<typeof actionSchema>;
export type ActionRequirements = z.infer<typeof actionRequirementsSchema>;
export type ActionVersion = z.infer<typeof actionVersionSchema>;
export type ExecutionStatus = z.infer<typeof executionStatusSchema>;
export type ExecutionCaller = z.infer<typeof executionCallerSchema>;
export type ExecutionSummary = z.infer<typeof executionSummarySchema>;
export type PaymentRecord = z.infer<typeof paymentRecordSchema>;
export type ExecutionDetail = z.infer<typeof executionDetailSchema>;
export type Analytics = z.infer<typeof analyticsSchema>;

export type TxSummary = { title: string; lines: { label: string; value: string }[] };

export type TypedDataRequest = {
  domain: object;
  types: object;
  primaryType: "Intent";
  message: object;
  summary: TxSummary;
};

export type TxRequest = { to: Address; data: Hex; summary: TxSummary };

export type GrantTerms = {
  active: boolean;
  expiresAt: number;
  perTxLimit: bigint;
  periodLimit: bigint;
  periodSeconds: number;
  templates: number;
  recipientAllowlistOn: boolean;
  maxSlippageBps: number;
};

export type GrantState = {
  grant: GrantTerms | null;
  recipients: Address[];
  assetsOut: Address[];
  spent: bigint;
  remainingInWindow: bigint;
  windowEndsAt: number;
};

export type SimResult = { ok: true } | { ok: false; code: ErrorCode | "unknown"; message: string };

export type ListExecutionsFilters = {
  actionId?: string;
  agentId?: string;
  status?: ExecutionStatus;
  paid?: boolean;
  from?: string;
  to?: string;
  cursor?: string;
  limit?: number;
};

export type ExecutionPage = { items: ExecutionSummary[]; nextCursor?: string };

export type AnalyticsRange = "7d" | "30d";
