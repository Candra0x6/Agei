import {
  APPROVAL_SIGNATURE_WINDOW_SECONDS,
  type Address,
  type Approval,
  approvalSchema,
  buildIntent,
  buildIntentTypedData,
  type ErrorCode,
  formatQusdcCompact,
  formatWqieCompact,
  type Hex,
  type Intent,
  MOCK_GATE,
  type PrepareApprovalResult,
  PortError,
  sameAddress,
  ZERO_ADDRESS,
  CHAIN,
} from "@/lib/contracts";
import { clock, isoAt } from "./clock";
import { applyExecute } from "./gate-core";
import { recoverIntentSigner } from "./signature";
import type { ApprovalRecord, ExecutionRecord, MockWorld } from "./state";
import { getScenario, setScenario, transact } from "./store";

export function presentApproval(record: ApprovalRecord): Approval {
  return approvalSchema.parse(record);
}

function executionOf(world: MockWorld, record: ApprovalRecord): ExecutionRecord | undefined {
  return world.executions.find((candidate) => candidate.id === record.executionId);
}

function settleExecution(
  world: MockWorld,
  record: ApprovalRecord,
  patch: { status: ExecutionRecord["status"]; errorCode: ErrorCode | null; txHash?: Hex | null; output?: unknown },
  nowMs: number,
): void {
  const execution = executionOf(world, record);
  if (!execution) {
    return;
  }
  execution.status = patch.status;
  execution.errorCode = patch.errorCode;
  execution.txHash = patch.txHash ?? null;
  execution.via = patch.status === "succeeded" ? "gate" : null;
  execution.approvalId = record.id;
  if (patch.output !== undefined) {
    execution.output = patch.output;
  }
  execution.trace = execution.trace.map((run) =>
    run.nodeId === record.nodeId
      ? {
          ...run,
          status: patch.status === "succeeded" ? "succeeded" : "failed",
          durationMs: Math.max(1, nowMs - run.startedAt),
          error:
            patch.errorCode === null
              ? undefined
              : { code: patch.errorCode, message: patch.status === "rejected" ? "You rejected this request." : "The request could not run." },
          outputSummary: patch.output !== undefined ? patch.output : run.outputSummary,
        }
      : run,
  );
}

export function expireDueApprovals(world: MockWorld, nowMs: number): boolean {
  let changed = false;
  for (const record of world.approvals) {
    if (record.status === "pending" && Date.parse(record.expiresAt) <= nowMs) {
      record.status = "expired";
      record.errorCode = "approval_expired";
      record.decidedAt = isoAt(nowMs);
      settleExecution(world, record, { status: "failed", errorCode: "approval_expired" }, nowMs);
      changed = true;
    }
  }
  return changed;
}

export function listApprovals(world: MockWorld, owner: Address, status: "pending" | "all"): Approval[] {
  return world.approvals
    .filter((record) => record.ownerAddress === owner && (status === "all" || record.status === "pending"))
    .sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt))
    .map(presentApproval);
}

function findApproval(world: MockWorld, owner: Address, id: string): ApprovalRecord {
  const record = world.approvals.find((candidate) => candidate.id === id && candidate.ownerAddress === owner);
  if (!record) {
    throw new PortError("not_found", "That approval does not exist or belongs to another account.");
  }
  return record;
}

function requirePending(record: ApprovalRecord): void {
  if (record.status === "expired") {
    throw new PortError("approval_expired", "This request waited more than 24 hours, so it can no longer be approved.");
  }
  if (record.status === "rejected") {
    throw new PortError("approval_rejected", "This request was already rejected.");
  }
  if (record.status !== "pending") {
    throw new PortError("validation_failed", "This request was already decided.");
  }
}

export function intentFor(record: ApprovalRecord, owner: Address): Intent {
  const nowSeconds = clock.nowSeconds();
  const base = buildIntent({
    owner,
    agent: owner,
    kind: record.template,
    token: record.token,
    recipient: record.recipient ?? ZERO_ADDRESS,
    assetOut: record.assetOut ?? ZERO_ADDRESS,
    amount: BigInt(record.amountAtomic),
    minOut: record.minOutAtomic === null ? 0n : BigInt(record.minOutAtomic),
    resourceId: record.resourceId,
    nonce: record.nonce,
    validForSeconds: APPROVAL_SIGNATURE_WINDOW_SECONDS,
    nowSeconds,
  });
  return {
    ...base,
    validAfter: record.validAfter ?? nowSeconds - 60,
    validBefore: record.validBefore ?? nowSeconds + APPROVAL_SIGNATURE_WINDOW_SECONDS,
  };
}

export function prepareApproval(owner: Address, id: string): PrepareApprovalResult {
  const nowMs = clock.now();
  const nowSeconds = Math.floor(nowMs / 1000);
  return transact((world) => {
    expireDueApprovals(world, nowMs);
    const record = findApproval(world, owner, id);
    requirePending(record);
    record.validAfter = nowSeconds - 60;
    record.validBefore = nowSeconds + APPROVAL_SIGNATURE_WINDOW_SECONDS;
    const intent = intentFor(record, owner);
    const typedData = buildIntentTypedData(intent, MOCK_GATE.address);
    const amountText = `${formatQusdcCompact(record.amountAtomic)} QUSDC`;
    const lines =
      record.template === "transfer"
        ? [
            { label: "Send", value: amountText },
            { label: "To", value: record.recipient ?? "" },
          ]
        : [
            { label: "Swap", value: amountText },
            { label: "Output asset", value: "WQIE, wrapped QIE" },
            { label: "At least", value: `${formatWqieCompact(record.minOutAtomic ?? "0")} WQIE` },
          ];
    return {
      typedData: {
        ...typedData,
        summary: {
          title: record.summary.title,
          lines: [
            ...lines,
            { label: "Network", value: `QIE ${CHAIN.id}` },
            { label: "Approval valid until", value: isoAt((nowSeconds + APPROVAL_SIGNATURE_WINDOW_SECONDS) * 1000) },
          ],
        },
      },
      validBefore: nowSeconds + APPROVAL_SIGNATURE_WINDOW_SECONDS,
    };
  });
}

function failApproval(owner: Address, id: string, code: ErrorCode, message: string): PortError {
  const nowMs = clock.now();
  transact((world) => {
    const record = findApproval(world, owner, id);
    record.status = "failed";
    record.errorCode = code;
    record.decidedAt = isoAt(nowMs);
    settleExecution(world, record, { status: "failed", errorCode: code }, nowMs);
  });
  return new PortError(code, message);
}

export function approveApproval(owner: Address, id: string, signature: Hex): Approval {
  const nowMs = clock.now();
  const nowSeconds = Math.floor(nowMs / 1000);
  const scenario = getScenario();
  const snapshot = transact((world) => {
    expireDueApprovals(world, nowMs);
    const record = findApproval(world, owner, id);
    requirePending(record);
    return { ...record };
  });
  if (snapshot.validBefore === null) {
    throw new PortError("validation_failed", "Prepare this approval before signing it.");
  }
  if (scenario.approval === "intent_expired") {
    setScenario({ approval: "ok" });
    throw failApproval(owner, id, "intent_expired", "The signed approval expired before it was sent, so this request is closed. The agent can ask again.");
  }
  if (nowSeconds > snapshot.validBefore) {
    throw failApproval(owner, id, "intent_expired", "The signed approval expired before it was sent, so this request is closed. The agent can ask again.");
  }
  const intent = intentFor(snapshot, owner);
  const signer = recoverIntentSigner(intent, signature);
  if (signer === null || !sameAddress(signer, owner)) {
    throw new PortError("invalid_signature", "The signature does not belong to your wallet.");
  }
  const outcome = transact((world): { approval: Approval } | { failure: PortError } => {
    const record = findApproval(world, owner, id);
    const result = applyExecute(world, intent, signature, nowSeconds, nowMs, scenario.swap);
    if (!result.ok) {
      record.status = "failed";
      record.errorCode = result.code;
      record.decidedAt = isoAt(nowMs);
      settleExecution(world, record, { status: "failed", errorCode: result.code }, nowMs);
      return { failure: new PortError(result.code, result.message) };
    }
    record.status = "executed";
    record.errorCode = null;
    record.txHash = result.hash;
    record.via = "gate";
    record.signature = signature;
    record.decidedAt = isoAt(nowMs);
    const output =
      record.template === "transfer"
        ? { status: "executed", transaction: result.hash, amountAtomic: record.amountAtomic, recipient: record.recipient, approvedByOwner: true }
        : {
            status: "executed",
            transaction: result.hash,
            amountInAtomic: record.amountAtomic,
            amountOut: { raw: result.amountOut.toString(), formatted: formatWqieCompact(result.amountOut) },
            approvedByOwner: true,
          };
    settleExecution(world, record, { status: "succeeded", errorCode: null, txHash: result.hash, output }, nowMs);
    return { approval: presentApproval(record) };
  });
  if ("failure" in outcome) {
    throw outcome.failure;
  }
  return outcome.approval;
}

export function rejectApproval(owner: Address, id: string): Approval {
  const nowMs = clock.now();
  return transact((world) => {
    expireDueApprovals(world, nowMs);
    const record = findApproval(world, owner, id);
    requirePending(record);
    record.status = "rejected";
    record.errorCode = "approval_rejected";
    record.decidedAt = isoAt(nowMs);
    settleExecution(world, record, { status: "rejected", errorCode: "approval_rejected" }, nowMs);
    return presentApproval(record);
  });
}
