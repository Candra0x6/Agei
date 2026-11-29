import { z } from "zod";
import type { TypedDataRequest } from "./dto";
import { formatQusdcCompact, formatWqieCompact, shortAddress } from "./money";
import { errorCodeSchema, type ErrorCode } from "./errors";
import { addressSchema, atomicSchema, hexSchema, isoSchema, type Address, type Hex } from "./primitives";

export const TEMPLATE_KINDS = ["transfer", "swap"] as const;
export type TemplateKind = (typeof TEMPLATE_KINDS)[number];
export const templateKindSchema = z.enum(TEMPLATE_KINDS);

export const APPROVAL_REASONS = ["over_limit_per_tx", "over_limit_period"] as const;
export type ApprovalReason = (typeof APPROVAL_REASONS)[number];
export const approvalReasonSchema = z.enum(APPROVAL_REASONS);

export const EXECUTION_VIAS = ["gate", "wallet"] as const;
export type ExecutionVia = (typeof EXECUTION_VIAS)[number];
export const executionViaSchema = z.enum(EXECUTION_VIAS);

export type ExecutionSpec =
  | { template: "transfer"; token: Address; recipient: Address; amountAtomic: bigint }
  | { template: "swap"; token: Address; assetOut: Address; amountInAtomic: bigint; minOutAtomic: bigint };

export type ExecutorResult =
  | { status: "executed"; transaction: Hex; amountOutAtomic?: bigint; via: ExecutionVia }
  | { status: "pending_approval"; approvalId: string; reason: ApprovalReason }
  | { status: "rejected"; code: ErrorCode; message: string };

export type ExecutorDecision =
  | { decision: "would_execute" }
  | { decision: "would_need_approval"; reason: ApprovalReason }
  | { decision: "would_reject"; code: ErrorCode; message: string };

export const agentGrantParamsSchema = z.object({
  token: addressSchema,
  perTxLimit: atomicSchema,
  periodLimit: atomicSchema,
  periodSeconds: z.number().int().positive(),
  expiresAt: z.number().int().nonnegative(),
  templates: z.array(templateKindSchema).min(1),
  recipients: z.array(addressSchema),
  recipientAllowlistOn: z.boolean(),
  assetsOut: z.array(addressSchema),
  maxSlippageBps: z.number().int().min(0).max(1000),
});

export const agentStatusSchema = z.enum(["pending_chain", "active", "revoked", "expired"]);
export const delegateModeSchema = z.enum(["managed", "external"]);
export const keyStateSchema = z.enum(["active", "expired", "revoked", "none"]);

export const agentSchema = z.object({
  id: z.string(),
  label: z.string(),
  status: agentStatusSchema,
  mcpUrl: z.string(),
  delegateAddress: addressSchema,
  delegateMode: delegateModeSchema,
  keyPrefix: z.string().nullable(),
  keyState: keyStateSchema,
  keyExpiresAt: isoSchema.nullable(),
  lastUsedAt: isoSchema.nullable(),
  allowedActionIds: z.array(z.string()),
  grant: agentGrantParamsSchema,
  createdAt: isoSchema,
});

export const agentPermissionsSchema = z.object({
  agent: agentSchema,
  allowanceAtomic: atomicSchema,
  balanceAtomic: atomicSchema,
  spentAtomic: atomicSchema,
  remainingInWindowAtomic: atomicSchema,
  windowEndsAt: z.number().int().nonnegative(),
  allowedActions: z.array(
    z.object({ id: z.string(), name: z.string(), templates: z.array(templateKindSchema) }),
  ),
  openApprovals: z.number().int().nonnegative(),
});

export const approvalStatusSchema = z.enum(["pending", "executed", "rejected", "expired", "failed"]);

export const approvalSummarySchema = z.object({
  title: z.string(),
  lines: z.array(z.object({ label: z.string(), value: z.string() })),
});

export const approvalSchema = z.object({
  id: z.string(),
  agentId: z.string(),
  agentLabel: z.string(),
  actionId: z.string(),
  actionName: z.string(),
  executionId: z.string(),
  template: templateKindSchema,
  reason: approvalReasonSchema,
  summary: approvalSummarySchema,
  token: addressSchema,
  amountAtomic: atomicSchema,
  recipient: addressSchema.nullable(),
  assetOut: addressSchema.nullable(),
  minOutAtomic: atomicSchema.nullable(),
  status: approvalStatusSchema,
  errorCode: errorCodeSchema.nullable(),
  txHash: hexSchema.nullable(),
  via: executionViaSchema.nullable(),
  createdAt: isoSchema,
  expiresAt: isoSchema,
  decidedAt: isoSchema.nullable(),
  perTxLimitAtomic: atomicSchema,
  remainingInWindowAtomic: atomicSchema,
});

export const agentToolSchema = z.object({
  name: z.string(),
  title: z.string(),
  description: z.string(),
  annotations: z.object({
    readOnlyHint: z.boolean(),
    destructiveHint: z.boolean(),
    idempotentHint: z.literal(false),
    openWorldHint: z.boolean(),
  }),
});

export const swapQuoteSchema = z.object({
  amountInAtomic: atomicSchema,
  amountOutAtomic: atomicSchema,
  minOutAtomic: atomicSchema,
  feeBps: z.literal(30),
  priceImpactBps: z.number(),
  thinLiquidity: z.boolean(),
  slippageBps: z.number().int(),
});

export type AgentGrantParams = z.infer<typeof agentGrantParamsSchema>;
export type AgentStatus = z.infer<typeof agentStatusSchema>;
export type DelegateMode = z.infer<typeof delegateModeSchema>;
export type KeyState = z.infer<typeof keyStateSchema>;
export type Agent = z.infer<typeof agentSchema>;
export type AgentPermissions = z.infer<typeof agentPermissionsSchema>;
export type ApprovalStatus = z.infer<typeof approvalStatusSchema>;
export type ApprovalSummary = z.infer<typeof approvalSummarySchema>;
export type Approval = z.infer<typeof approvalSchema>;
export type AgentTool = z.infer<typeof agentToolSchema>;
export type SwapQuote = z.infer<typeof swapQuoteSchema>;

export type WouldExecute = {
  template: TemplateKind;
  summary: string;
  decision?: ExecutorDecision;
};

export type CreateAgentArgs = {
  label: string;
  delegateMode: DelegateMode;
  allowedActionIds: string[];
  grant: AgentGrantParams;
  externalDelegate?: Address;
};

export type AgentSecret = { agent: Agent; key: string | null };

export type PrepareApprovalResult = {
  typedData: TypedDataRequest;
  validBefore: number;
};

export const AGENT_KEY_PREFIX = "agei_live_";

export function isOpenApproval(approval: Approval): boolean {
  return approval.status === "pending";
}

export function approvalReasonCopy(reason: ApprovalReason): string {
  return reason === "over_limit_per_tx" ? "over the per-call cap" : "over the daily budget";
}

export function specTitle(spec: ExecutionSpec): string {
  if (spec.template === "transfer") {
    return `Pay ${formatQusdcCompact(spec.amountAtomic)} QUSDC to ${shortAddress(spec.recipient)}`;
  }
  return `Swap ${formatQusdcCompact(spec.amountInAtomic)} QUSDC to WQIE, at least ${formatWqieCompact(spec.minOutAtomic)} WQIE`;
}

export function specWould(spec: ExecutionSpec): string {
  if (spec.template === "transfer") {
    return `Would send ${formatQusdcCompact(spec.amountAtomic)} QUSDC to ${shortAddress(spec.recipient)}`;
  }
  return `Would swap ${formatQusdcCompact(spec.amountInAtomic)} QUSDC to WQIE, at least ${formatWqieCompact(spec.minOutAtomic)} WQIE`;
}

export function specAmountAtomic(spec: ExecutionSpec): bigint {
  return spec.template === "transfer" ? spec.amountAtomic : spec.amountInAtomic;
}
