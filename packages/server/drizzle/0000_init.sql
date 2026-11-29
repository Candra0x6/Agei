CREATE TABLE "action" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_address" text NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"draft_graph" jsonb NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"current_version_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "action_owner_slug_unique" UNIQUE("owner_address","slug")
);
--> statement-breakpoint
CREATE TABLE "action_version" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"action_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"graph" jsonb NOT NULL,
	"input_schema" jsonb NOT NULL,
	"output_shape" jsonb NOT NULL,
	"pricing" jsonb,
	"requirements" jsonb NOT NULL,
	"tool_name" text NOT NULL,
	"published_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "action_version_unique" UNIQUE("action_id","version")
);
--> statement-breakpoint
CREATE TABLE "agent_grant" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_address" text NOT NULL,
	"label" text NOT NULL,
	"delegate_mode" text NOT NULL,
	"delegate_address" text NOT NULL,
	"key_prefix" text,
	"key_hash" text,
	"key_expires_at" timestamp with time zone,
	"key_revoked_at" timestamp with time zone,
	"allowed_action_ids" uuid[] DEFAULT '{}' NOT NULL,
	"grant" jsonb NOT NULL,
	"chain_status" text DEFAULT 'pending_chain' NOT NULL,
	"last_synced_block" bigint,
	"last_used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agent_grant_key_hash_unique" UNIQUE("key_hash")
);
--> statement-breakpoint
CREATE TABLE "approval" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_address" text NOT NULL,
	"execution_id" uuid NOT NULL,
	"agent_grant_id" uuid NOT NULL,
	"node_id" text NOT NULL,
	"template" text NOT NULL,
	"reason" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"intent" jsonb NOT NULL,
	"summary" jsonb NOT NULL,
	"valid_after" bigint,
	"valid_before" bigint,
	"signature" text,
	"tx_hash" text,
	"error_code" text,
	"via" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"decided_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "auth_nonce" (
	"nonce" text PRIMARY KEY NOT NULL,
	"address" text NOT NULL,
	"message" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "challenge" (
	"resource_id" text PRIMARY KEY NOT NULL,
	"action_version_id" uuid NOT NULL,
	"input_hash" text NOT NULL,
	"requirements" jsonb NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"status" text DEFAULT 'issued' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "execution" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_address" text NOT NULL,
	"action_id" uuid,
	"action_version_id" uuid,
	"agent_grant_id" uuid,
	"caller" text NOT NULL,
	"status" text NOT NULL,
	"resource_id" text,
	"input_hash" text NOT NULL,
	"error_code" text,
	"input_summary" jsonb,
	"output_summary" jsonb,
	"tx_hash" text,
	"via" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"duration_ms" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "execution_resource_id_unique" UNIQUE("resource_id")
);
--> statement-breakpoint
CREATE TABLE "integration_connection" (
	"owner_address" text NOT NULL,
	"integration_id" text NOT NULL,
	"status" text NOT NULL,
	"config" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"connected_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "integration_connection_owner_address_integration_id_pk" PRIMARY KEY("owner_address","integration_id")
);
--> statement-breakpoint
CREATE TABLE "node_run" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"execution_id" uuid NOT NULL,
	"seq" integer NOT NULL,
	"node_id" text NOT NULL,
	"type" text NOT NULL,
	"status" text NOT NULL,
	"duration_ms" integer DEFAULT 0 NOT NULL,
	"input_summary" jsonb,
	"output_summary" jsonb,
	"error_code" text
);
--> statement-breakpoint
CREATE TABLE "owner" (
	"address" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"execution_id" uuid NOT NULL,
	"resource_id" text NOT NULL,
	"payer" text NOT NULL,
	"pay_to" text NOT NULL,
	"token" text NOT NULL,
	"amount_atomic" text NOT NULL,
	"tx_hash" text,
	"status" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_resource_id_unique" UNIQUE("resource_id")
);
--> statement-breakpoint
CREATE TABLE "secret" (
	"owner_address" text NOT NULL,
	"name" text NOT NULL,
	"ciphertext" text NOT NULL,
	"iv" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "secret_owner_address_name_pk" PRIMARY KEY("owner_address","name")
);
--> statement-breakpoint
ALTER TABLE "action" ADD CONSTRAINT "action_owner_address_owner_address_fk" FOREIGN KEY ("owner_address") REFERENCES "public"."owner"("address") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "action_version" ADD CONSTRAINT "action_version_action_id_action_id_fk" FOREIGN KEY ("action_id") REFERENCES "public"."action"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_grant" ADD CONSTRAINT "agent_grant_owner_address_owner_address_fk" FOREIGN KEY ("owner_address") REFERENCES "public"."owner"("address") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "approval" ADD CONSTRAINT "approval_owner_address_owner_address_fk" FOREIGN KEY ("owner_address") REFERENCES "public"."owner"("address") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "approval" ADD CONSTRAINT "approval_execution_id_execution_id_fk" FOREIGN KEY ("execution_id") REFERENCES "public"."execution"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "approval" ADD CONSTRAINT "approval_agent_grant_id_agent_grant_id_fk" FOREIGN KEY ("agent_grant_id") REFERENCES "public"."agent_grant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge" ADD CONSTRAINT "challenge_action_version_id_action_version_id_fk" FOREIGN KEY ("action_version_id") REFERENCES "public"."action_version"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "execution" ADD CONSTRAINT "execution_owner_address_owner_address_fk" FOREIGN KEY ("owner_address") REFERENCES "public"."owner"("address") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "execution" ADD CONSTRAINT "execution_action_id_action_id_fk" FOREIGN KEY ("action_id") REFERENCES "public"."action"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "execution" ADD CONSTRAINT "execution_action_version_id_action_version_id_fk" FOREIGN KEY ("action_version_id") REFERENCES "public"."action_version"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "execution" ADD CONSTRAINT "execution_agent_grant_id_agent_grant_id_fk" FOREIGN KEY ("agent_grant_id") REFERENCES "public"."agent_grant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "integration_connection" ADD CONSTRAINT "integration_connection_owner_address_owner_address_fk" FOREIGN KEY ("owner_address") REFERENCES "public"."owner"("address") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "node_run" ADD CONSTRAINT "node_run_execution_id_execution_id_fk" FOREIGN KEY ("execution_id") REFERENCES "public"."execution"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment" ADD CONSTRAINT "payment_execution_id_execution_id_fk" FOREIGN KEY ("execution_id") REFERENCES "public"."execution"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "secret" ADD CONSTRAINT "secret_owner_address_owner_address_fk" FOREIGN KEY ("owner_address") REFERENCES "public"."owner"("address") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "action_owner_updated_idx" ON "action" USING btree ("owner_address","updated_at");--> statement-breakpoint
CREATE INDEX "agent_grant_owner_idx" ON "agent_grant" USING btree ("owner_address");--> statement-breakpoint
CREATE INDEX "approval_owner_status_idx" ON "approval" USING btree ("owner_address","status");--> statement-breakpoint
CREATE INDEX "auth_nonce_address_idx" ON "auth_nonce" USING btree ("address");--> statement-breakpoint
CREATE INDEX "auth_nonce_expires_idx" ON "auth_nonce" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "execution_owner_started_idx" ON "execution" USING btree ("owner_address","started_at");--> statement-breakpoint
CREATE INDEX "execution_action_idx" ON "execution" USING btree ("action_id");--> statement-breakpoint
CREATE INDEX "node_run_execution_idx" ON "node_run" USING btree ("execution_id","seq");