import { z } from "zod";
import {
  actionSchema,
  actionVersionSchema,
  addressSchema,
  agentGrantParamsSchema,
  agentStatusSchema,
  approvalSchema,
  atomicSchema,
  bytes32Schema,
  delegateModeSchema,
  executionDetailSchema,
  hexSchema,
  isoSchema,
  paymentRequirementsSchema,
  paymentResourceSchema,
} from "@/lib/contracts";
import { mockScenarioSchema } from "./scenario";

export const MOCK_SCHEMA_VERSION = 1;
export const STORAGE_KEY = "agei.mock.v1";

export const PRESET_NAMES = ["fresh", "demo-ready", "busy"] as const;
export type PresetName = (typeof PRESET_NAMES)[number];

const balanceMapSchema = z.object({ QIE: atomicSchema, QUSDC: atomicSchema, WQIE: atomicSchema });

export const agentRecordSchema = z.object({
  id: z.string(),
  ownerAddress: addressSchema,
  label: z.string(),
  delegateMode: delegateModeSchema,
  delegateAddress: addressSchema,
  keyHash: z.string().nullable(),
  keyPrefix: z.string().nullable(),
  keyExpiresAt: isoSchema.nullable(),
  keyRevokedAt: isoSchema.nullable(),
  allowedActionIds: z.array(z.string()),
  grant: agentGrantParamsSchema,
  chainStatus: agentStatusSchema,
  lastUsedAt: isoSchema.nullable(),
  createdAt: isoSchema,
});

export const approvalRecordSchema = approvalSchema.extend({
  ownerAddress: addressSchema,
  nodeId: z.string(),
  nonce: bytes32Schema,
  resourceId: bytes32Schema,
  validAfter: z.number().nullable(),
  validBefore: z.number().nullable(),
  signature: hexSchema.nullable(),
});

export const integrationRowSchema = z.object({ connectedAt: isoSchema });

export const executionRecordSchema = executionDetailSchema.extend({
  ownerAddress: addressSchema,
  resourceId: bytes32Schema.nullable(),
});

export const challengeRecordSchema = z.object({
  resourceId: bytes32Schema,
  ownerAddress: addressSchema,
  actionId: z.string(),
  versionId: z.string(),
  toolName: z.string(),
  inputHash: z.string(),
  requirements: paymentRequirementsSchema,
  resource: paymentResourceSchema,
  expiresAt: z.number(),
  status: z.enum(["issued", "settling", "settled", "failed", "expired"]),
  attempts: z.number().int().nonnegative(),
  executionId: z.string().nullable(),
  txHash: hexSchema.nullable(),
});

export const grantTermsSchema = z.object({
  active: z.boolean(),
  expiresAt: z.number().int().nonnegative(),
  perTxLimit: atomicSchema,
  periodLimit: atomicSchema,
  periodSeconds: z.number().int().nonnegative(),
  templates: z.number().int().nonnegative(),
  recipientAllowlistOn: z.boolean(),
  maxSlippageBps: z.number().int().nonnegative(),
});

export const grantRecordSchema = z.object({
  owner: addressSchema,
  agent: addressSchema,
  token: addressSchema,
  grant: grantTermsSchema,
  recipients: z.array(addressSchema),
  assetsOut: z.array(addressSchema),
  window: z.object({ startedAt: z.number(), spent: atomicSchema }).nullable(),
});

export const TX_KINDS = [
  "approve",
  "transfer",
  "setGrant",
  "revokeGrant",
  "revokeAll",
  "setRecipient",
  "setAssetOut",
  "execute",
  "unknown",
] as const;
export type TxKind = (typeof TX_KINDS)[number];

export const txRecordSchema = z.object({
  hash: hexSchema,
  kind: z.enum(TX_KINDS),
  from: addressSchema,
  to: addressSchema,
  data: hexSchema,
  status: z.enum(["pending", "success", "reverted"]),
  blockNumber: z.number(),
  summary: z.string(),
  confirmAt: z.number(),
  willRevert: z.boolean(),
  revertReason: z.string().nullable(),
  label: z.string().nullable(),
});

export const mockWorldSchema = z.object({
  schemaVersion: z.literal(MOCK_SCHEMA_VERSION),
  preset: z.enum(PRESET_NAMES),
  epoch: z.number(),
  wallet: z.object({ connected: z.boolean(), chainId: z.number(), activeAccount: addressSchema }),
  session: z.object({ address: addressSchema.nullable() }),
  sessions: z.record(z.string(), z.object({ expiresAt: isoSchema })),
  authNonces: z.record(z.string(), z.object({ nonce: z.string(), message: z.string() })),
  actions: z.array(actionSchema),
  versions: z.array(actionVersionSchema),
  integrations: z.record(z.string(), z.record(z.string(), integrationRowSchema)),
  agents: z.array(agentRecordSchema),
  approvals: z.array(approvalRecordSchema),
  secrets: z.record(z.string(), z.record(z.string(), z.object({ value: z.string(), createdAt: isoSchema }))),
  executions: z.array(executionRecordSchema),
  challenges: z.array(challengeRecordSchema),
  grants: z.array(grantRecordSchema),
  nonces: z.array(z.string()),
  balances: z.record(z.string(), balanceMapSchema),
  allowances: z.record(z.string(), z.record(z.string(), z.record(z.string(), atomicSchema))),
  txs: z.array(txRecordSchema),
  blockNumber: z.number(),
  counters: z.record(z.string(), z.number()),
  scenario: mockScenarioSchema,
});

export type MockWorld = z.infer<typeof mockWorldSchema>;
export type AgentRecord = z.infer<typeof agentRecordSchema>;
export type ApprovalRecord = z.infer<typeof approvalRecordSchema>;
export type GrantTermsRecord = z.infer<typeof grantTermsSchema>;
export type ExecutionRecord = z.infer<typeof executionRecordSchema>;
export type ChallengeRecord = z.infer<typeof challengeRecordSchema>;
export type GrantRecord = z.infer<typeof grantRecordSchema>;
export type TxRecord = z.infer<typeof txRecordSchema>;
export type BalanceMap = z.infer<typeof balanceMapSchema>;
