import {
  bigint,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import type { Address, Pricing } from "@agei/shared";

const timestamptz = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

export const owner = pgTable("owner", {
  address: text("address").$type<Address>().primaryKey(),
  createdAt: timestamptz("created_at").notNull().defaultNow(),
});

export const authNonce = pgTable(
  "auth_nonce",
  {
    nonce: text("nonce").primaryKey(),
    address: text("address").notNull(),
    message: text("message").notNull(),
    expiresAt: timestamptz("expires_at").notNull(),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
  },
  (table) => [index("auth_nonce_address_idx").on(table.address), index("auth_nonce_expires_idx").on(table.expiresAt)],
);

export const integrationConnection = pgTable(
  "integration_connection",
  {
    ownerAddress: text("owner_address").$type<Address>()
      .notNull()
      .references(() => owner.address),
    integrationId: text("integration_id").notNull(),
    status: text("status", { enum: ["connected", "disconnected"] }).notNull(),
    config: jsonb("config").notNull().default({}),
    connectedAt: timestamptz("connected_at"),
    updatedAt: timestamptz("updated_at").notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.ownerAddress, table.integrationId] })],
);

export const action = pgTable(
  "action",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerAddress: text("owner_address").$type<Address>()
      .notNull()
      .references(() => owner.address),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    status: text("status", { enum: ["draft", "published", "paused"] }).notNull().default("draft"),
    draftGraph: jsonb("draft_graph").notNull(),
    revision: integer("revision").notNull().default(1),
    currentVersionId: uuid("current_version_id"),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
    updatedAt: timestamptz("updated_at").notNull().defaultNow(),
  },
  (table) => [
    unique("action_owner_slug_unique").on(table.ownerAddress, table.slug),
    index("action_owner_updated_idx").on(table.ownerAddress, table.updatedAt),
  ],
);

export const actionVersion = pgTable(
  "action_version",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actionId: uuid("action_id")
      .notNull()
      .references(() => action.id),
    version: integer("version").notNull(),
    graph: jsonb("graph").notNull(),
    inputSchema: jsonb("input_schema").notNull(),
    outputShape: jsonb("output_shape").notNull(),
    pricing: jsonb("pricing").$type<Pricing | null>(),
    requirements: jsonb("requirements").notNull(),
    toolName: text("tool_name").notNull(),
    publishedAt: timestamptz("published_at").notNull().defaultNow(),
  },
  (table) => [unique("action_version_unique").on(table.actionId, table.version)],
);

export const agentGrant = pgTable(
  "agent_grant",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerAddress: text("owner_address").$type<Address>()
      .notNull()
      .references(() => owner.address),
    label: text("label").notNull(),
    delegateMode: text("delegate_mode", { enum: ["managed", "external"] }).notNull(),
    delegateAddress: text("delegate_address").$type<Address>().notNull(),
    keyPrefix: text("key_prefix"),
    keyHash: text("key_hash").unique(),
    keyExpiresAt: timestamptz("key_expires_at"),
    keyRevokedAt: timestamptz("key_revoked_at"),
    allowedActionIds: uuid("allowed_action_ids").array().notNull().default([]),
    grant: jsonb("grant").notNull(),
    chainStatus: text("chain_status", { enum: ["pending_chain", "active", "revoked", "expired"] })
      .notNull()
      .default("pending_chain"),
    lastSyncedBlock: bigint("last_synced_block", { mode: "number" }),
    lastUsedAt: timestamptz("last_used_at"),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
  },
  (table) => [index("agent_grant_owner_idx").on(table.ownerAddress)],
);

export const execution = pgTable(
  "execution",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerAddress: text("owner_address").$type<Address>()
      .notNull()
      .references(() => owner.address),
    actionId: uuid("action_id").references(() => action.id),
    actionVersionId: uuid("action_version_id").references(() => actionVersion.id),
    agentGrantId: uuid("agent_grant_id").references(() => agentGrant.id),
    caller: text("caller", { enum: ["test", "mcp", "rest"] }).notNull(),
    status: text("status", {
      enum: ["succeeded", "failed", "payment_required", "settlement_pending", "pending_approval", "rejected"],
    }).notNull(),
    resourceId: text("resource_id").unique(),
    inputHash: text("input_hash").notNull(),
    errorCode: text("error_code"),
    inputSummary: jsonb("input_summary"),
    outputSummary: jsonb("output_summary"),
    txHash: text("tx_hash"),
    via: text("via", { enum: ["gate", "wallet"] }),
    startedAt: timestamptz("started_at").notNull().defaultNow(),
    durationMs: integer("duration_ms").notNull().default(0),
  },
  (table) => [
    index("execution_owner_started_idx").on(table.ownerAddress, table.startedAt),
    index("execution_action_idx").on(table.actionId),
  ],
);

export const nodeRun = pgTable(
  "node_run",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    executionId: uuid("execution_id")
      .notNull()
      .references(() => execution.id, { onDelete: "cascade" }),
    seq: integer("seq").notNull(),
    nodeId: text("node_id").notNull(),
    type: text("type").notNull(),
    status: text("status", { enum: ["succeeded", "failed", "skipped", "pending"] }).notNull(),
    durationMs: integer("duration_ms").notNull().default(0),
    inputSummary: jsonb("input_summary"),
    outputSummary: jsonb("output_summary"),
    errorCode: text("error_code"),
  },
  (table) => [index("node_run_execution_idx").on(table.executionId, table.seq)],
);

export const approval = pgTable(
  "approval",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerAddress: text("owner_address").$type<Address>()
      .notNull()
      .references(() => owner.address),
    executionId: uuid("execution_id")
      .notNull()
      .references(() => execution.id),
    agentGrantId: uuid("agent_grant_id")
      .notNull()
      .references(() => agentGrant.id),
    nodeId: text("node_id").notNull(),
    template: text("template", { enum: ["transfer", "swap"] }).notNull(),
    reason: text("reason", { enum: ["over_limit_per_tx", "over_limit_period"] }).notNull(),
    status: text("status", { enum: ["pending", "executed", "rejected", "expired", "failed"] })
      .notNull()
      .default("pending"),
    intent: jsonb("intent").notNull(),
    summary: jsonb("summary").notNull(),
    validAfter: bigint("valid_after", { mode: "number" }),
    validBefore: bigint("valid_before", { mode: "number" }),
    signature: text("signature"),
    txHash: text("tx_hash"),
    errorCode: text("error_code"),
    via: text("via", { enum: ["gate", "wallet"] }),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
    expiresAt: timestamptz("expires_at").notNull(),
    decidedAt: timestamptz("decided_at"),
  },
  (table) => [index("approval_owner_status_idx").on(table.ownerAddress, table.status)],
);

export const payment = pgTable("payment", {
  id: uuid("id").primaryKey().defaultRandom(),
  executionId: uuid("execution_id")
    .notNull()
    .references(() => execution.id),
  resourceId: text("resource_id").notNull().unique(),
  payer: text("payer").notNull(),
  payTo: text("pay_to").notNull(),
  token: text("token").notNull(),
  amountAtomic: text("amount_atomic").notNull(),
  txHash: text("tx_hash"),
  status: text("status", { enum: ["verified", "settled", "pending", "failed"] }).notNull(),
  createdAt: timestamptz("created_at").notNull().defaultNow(),
});

export const challenge = pgTable("challenge", {
  resourceId: text("resource_id").primaryKey(),
  actionVersionId: uuid("action_version_id")
    .notNull()
    .references(() => actionVersion.id),
  inputHash: text("input_hash").notNull(),
  requirements: jsonb("requirements").notNull(),
  expiresAt: timestamptz("expires_at").notNull(),
  status: text("status", { enum: ["issued", "settling", "settled", "failed", "expired"] })
    .notNull()
    .default("issued"),
  createdAt: timestamptz("created_at").notNull().defaultNow(),
});

export const secret = pgTable(
  "secret",
  {
    ownerAddress: text("owner_address").$type<Address>()
      .notNull()
      .references(() => owner.address),
    name: text("name").notNull(),
    ciphertext: text("ciphertext").notNull(),
    iv: text("iv").notNull(),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.ownerAddress, table.name] })],
);
