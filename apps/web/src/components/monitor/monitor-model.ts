import {
  type ActionSummary,
  type Address,
  type Agent,
  type Approval,
  approvalReasonCopy,
  ERROR_COPY,
  type ErrorCode,
  type ExecutionSummary,
  type ExecutionVia,
  formatQusdcCompact,
  formatWqieCompact,
  type Hex,
  shortAddress,
  toolNameFromSlug,
} from "@/lib/contracts";
import type { Status } from "@/components/feedback/status-pill";

export const HOUR_MS = 3_600_000;
export const BUCKET_COUNT = 24;

export type CallState = "success" | "failed" | "settling" | "pending_approval" | "rejected";

export type CallRow = {
  id: string;
  startedAtMs: number;
  agent: string;
  tool: string;
  amount: bigint | null;
  incoming: boolean;
  payer: Address | null;
  state: CallState;
  code: ErrorCode | null;
  reason: string | null;
  txHash: Hex | null;
  via: ExecutionVia | null;
};

function stateOf(status: ExecutionSummary["status"]): CallState {
  switch (status) {
    case "succeeded":
      return "success";
    case "settlement_pending":
      return "settling";
    case "pending_approval":
      return "pending_approval";
    case "rejected":
      return "rejected";
    case "failed":
    case "payment_required":
      return "failed";
  }
}

function agentNameOf(execution: ExecutionSummary): string {
  if (execution.agentLabel !== null) {
    return execution.agentLabel;
  }
  if (execution.paid) {
    return "External agent";
  }
  return execution.caller === "rest" ? "REST client" : "MCP agent";
}

export function toolNameMap(actions: readonly ActionSummary[]): ReadonlyMap<string, string> {
  return new Map(actions.map((action): [string, string] => [action.id, toolNameFromSlug(action.slug)]));
}

export function toCallRow(execution: ExecutionSummary, tools: ReadonlyMap<string, string>): CallRow {
  const state = stateOf(execution.status);
  const code: ErrorCode | null =
    state === "failed" || state === "rejected" ? (execution.errorCode ?? "internal_error") : null;
  const incoming = execution.paid && execution.payer !== null;
  let reason: string | null = null;
  if (incoming && execution.payer !== null && state === "success") {
    reason = `Received from ${shortAddress(execution.payer)} over x402.`;
  } else if (code !== null) {
    reason = ERROR_COPY[code].message;
  } else if (state === "pending_approval") {
    reason = execution.summary === null ? "Waiting for you to approve it." : `${execution.summary}. Waiting for you to approve it.`;
  } else if (state === "settling") {
    reason = "Sent to QIE and waiting for confirmation.";
  }
  return {
    id: execution.id,
    startedAtMs: Date.parse(execution.startedAt),
    agent: agentNameOf(execution),
    tool: tools.get(execution.actionId) ?? execution.actionName,
    amount: execution.amountAtomic === null ? null : BigInt(execution.amountAtomic),
    incoming,
    payer: execution.payer,
    state,
    code,
    reason,
    txHash: execution.txHash,
    via: execution.via,
  };
}

export function liveCalls(executions: readonly ExecutionSummary[]): ExecutionSummary[] {
  return executions
    .filter((execution) => execution.caller !== "test" && execution.status !== "payment_required")
    .sort((left, right) => Date.parse(right.startedAt) - Date.parse(left.startedAt));
}

export type MonitorStats = {
  calls: number;
  succeeded: number;
  failed: number;
  moved: bigint;
  successRate: number | null;
  callsByHour: number[];
  movedByHour: number[];
  bucketStarts: number[];
};

export function computeStats(executions: readonly ExecutionSummary[], nowMs: number): MonitorStats {
  const callsByHour: number[] = Array.from({ length: BUCKET_COUNT }, () => 0);
  const movedByHour: number[] = Array.from({ length: BUCKET_COUNT }, () => 0);
  const bucketStarts = Array.from({ length: BUCKET_COUNT }, (_, index) => nowMs - (BUCKET_COUNT - index) * HOUR_MS);
  let calls = 0;
  let succeeded = 0;
  let failed = 0;
  let moved = 0n;
  for (const execution of executions) {
    if (execution.caller === "test" || execution.status === "payment_required") {
      continue;
    }
    const age = nowMs - Date.parse(execution.startedAt);
    if (age >= BUCKET_COUNT * HOUR_MS) {
      continue;
    }
    const bucket = Math.min(BUCKET_COUNT - 1, Math.max(0, BUCKET_COUNT - 1 - Math.floor(Math.max(0, age) / HOUR_MS)));
    calls += 1;
    callsByHour[bucket] = (callsByHour[bucket] ?? 0) + 1;
    if (execution.status === "succeeded") {
      succeeded += 1;
    } else if (
      execution.status === "failed" ||
      (execution.status === "rejected" && execution.errorCode !== "approval_rejected")
    ) {
      failed += 1;
    }
    if (execution.status === "succeeded" && execution.agentId !== null && execution.amountAtomic !== null) {
      const amount = BigInt(execution.amountAtomic);
      moved += amount;
      movedByHour[bucket] = (movedByHour[bucket] ?? 0) + Number(amount) / 1_000_000;
    }
  }
  const decided = succeeded + failed;
  return {
    calls,
    succeeded,
    failed,
    moved,
    successRate: decided === 0 ? null : succeeded / decided,
    callsByHour,
    movedByHour,
    bucketStarts,
  };
}

const AGENT_ORDER: Record<Agent["status"], number> = { active: 0, pending_chain: 1, expired: 2, revoked: 3 };

export function sortAgents(agents: readonly Agent[]): Agent[] {
  return [...agents].sort(
    (left, right) =>
      AGENT_ORDER[left.status] - AGENT_ORDER[right.status] || Date.parse(left.createdAt) - Date.parse(right.createdAt),
  );
}

export function agentPill(agent: Agent): { status: Status; label: string } {
  switch (agent.status) {
    case "active":
      return { status: "active", label: "Active" };
    case "pending_chain":
      return { status: "pending", label: "Needs signature" };
    case "expired":
      return { status: "expired", label: "Expired" };
    case "revoked":
      return { status: "revoked", label: "Revoked" };
  }
}

export function isRevokeUnfinished(agent: Agent): boolean {
  return agent.delegateMode === "managed" && agent.keyState === "revoked" && agent.status === "active";
}

export function spendRatio(spent: bigint, limit: bigint): number {
  if (limit <= 0n) {
    return 0;
  }
  return Math.min(1, Number((spent * 10_000n) / limit) / 10_000);
}

export function publishedFreeActions(actions: readonly ActionSummary[]): ActionSummary[] {
  return actions
    .filter((action) => action.status === "published" && action.pricing === null)
    .sort((left, right) => left.name.localeCompare(right.name));
}

export function approvalSummaryText(approval: Approval): string {
  const amount = `${formatQusdcCompact(approval.amountAtomic)} QUSDC`;
  if (approval.template === "transfer") {
    return `Send ${amount} to ${approval.recipient === null ? "the recipient" : shortAddress(approval.recipient)}`;
  }
  const minimum = approval.minOutAtomic === null ? "" : `, at least ${formatWqieCompact(approval.minOutAtomic)} WQIE`;
  return `Swap ${amount} to WQIE${minimum}`;
}

export function approvalReasonText(approval: Approval): string {
  const reason = approvalReasonCopy(approval.reason);
  const head = `${reason.charAt(0).toUpperCase()}${reason.slice(1)}`;
  if (approval.reason === "over_limit_per_tx") {
    return `${head}: limit ${formatQusdcCompact(approval.perTxLimitAtomic)} QUSDC`;
  }
  return `${head}: ${formatQusdcCompact(approval.remainingInWindowAtomic)} QUSDC left`;
}

const FLASH_MS = 8_000;
const ATTENTION_MS = 300_000;

export type ApprovalGroups = { pending: Approval[]; resolved: Approval[] };

export function groupApprovals(
  approvals: readonly Approval[],
  nowMs: number,
  dismissed: ReadonlySet<string>,
): ApprovalGroups {
  const pending: Approval[] = [];
  const resolved: Approval[] = [];
  for (const approval of approvals) {
    if (approval.status === "pending") {
      pending.push(approval);
      continue;
    }
    if (dismissed.has(approval.id) || approval.decidedAt === null) {
      continue;
    }
    const window = approval.status === "expired" || approval.status === "failed" ? ATTENTION_MS : FLASH_MS;
    if (nowMs - Date.parse(approval.decidedAt) < window) {
      resolved.push(approval);
    }
  }
  pending.sort((left, right) => Date.parse(left.expiresAt) - Date.parse(right.expiresAt));
  resolved.sort((left, right) => Date.parse(right.decidedAt ?? "0") - Date.parse(left.decidedAt ?? "0"));
  return { pending, resolved };
}
