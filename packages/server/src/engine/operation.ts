import {
  type ConfigIssue,
  type ErrorCode,
  type Hex,
  type NodeConfig,
  type NodeType,
  parseNodeConfig,
  type PaymentPayload,
  type PaymentRequirements,
  type SettlementResponse,
  type TemplateKind,
  type Address,
} from "@agei/shared";
import type { Ports } from "../ports/types";

export type OpOutcome<O> =
  | { ok: true; output: O; outputSummary?: unknown; simulated?: boolean; payment?: SettlementResponse }
  | { ok: false; error: { code: ErrorCode; message: string }; payment?: SettlementResponse }
  | { ok: "pending_approval"; approvalId: string }
  | { ok: "payment_required"; requirements: PaymentRequirements };

export type OpContext = {
  ownerAddress: Address;
  agentId: string | null;
  executionId: string;
  nodeId: string;
  mode: "test" | "live";
  ports: Ports;
  actionVersionId: string;
  inputHash: string;
  resourceId?: Hex;
  payment?: PaymentPayload;
};

export type OperationSpec<T extends NodeType, O> = {
  nodeType: T;
  kind: "read" | "write";
  template: TemplateKind | "x402_call" | null;
  validate(config: NodeConfig<T>): ConfigIssue[];
  summarize(config: NodeConfig<T>): string;
  run(ctx: OpContext, config: NodeConfig<T>): Promise<OpOutcome<O>>;
};

export type AnyOperation = {
  nodeType: NodeType;
  kind: "read" | "write";
  template: TemplateKind | "x402_call" | null;
  validate(config: unknown): ConfigIssue[];
  summarize(config: unknown): string;
  run(ctx: OpContext, config: unknown): Promise<OpOutcome<unknown>>;
};

function describeIssues(issues: ConfigIssue[]): string {
  const first = issues[0];
  if (first === undefined) {
    return "The settings are not valid.";
  }
  return `${first.path === "" ? "settings" : first.path} ${first.message}.`;
}

export function defineOperation<T extends NodeType, O>(spec: OperationSpec<T, O>): AnyOperation {
  return {
    nodeType: spec.nodeType,
    kind: spec.kind,
    template: spec.template,
    validate(config) {
      const parsed = parseNodeConfig(spec.nodeType, config);
      return parsed.ok ? spec.validate(parsed.data) : parsed.issues;
    },
    summarize(config) {
      const parsed = parseNodeConfig(spec.nodeType, config);
      return parsed.ok ? spec.summarize(parsed.data) : spec.nodeType;
    },
    async run(ctx, config) {
      const parsed = parseNodeConfig(spec.nodeType, config);
      if (!parsed.ok) {
        return { ok: false, error: { code: "validation_failed", message: describeIssues(parsed.issues) } };
      }
      const issues = spec.validate(parsed.data);
      if (issues.length > 0) {
        return { ok: false, error: { code: "validation_failed", message: describeIssues(issues) } };
      }
      return spec.run(ctx, parsed.data);
    },
  };
}

export function fail(code: ErrorCode, message: string): { ok: false; error: { code: ErrorCode; message: string } } {
  return { ok: false, error: { code, message } };
}
