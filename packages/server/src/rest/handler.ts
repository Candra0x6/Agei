import {
  type Address,
  type ErrorCode,
  errorStatus,
  explorerTxUrl,
  type Hex,
  isAddress,
  isPortError,
  type PaymentPayload,
  paymentPayloadSchema,
  type PaymentRequired,
  type PaymentRequirements,
  paymentRequirementsSchema,
  PAYMENT_HEADERS,
  PortError,
  type SettlementResponse,
  decodeHeader,
  encodeHeader,
  getProfile,
  sameAddress,
  SLUG_PATTERN,
  toAddress,
} from "@agei/shared";
import { and, eq } from "drizzle-orm";
import { authenticateAgentKey, readBearer } from "../agents/keys";
import type { AgentRow } from "../agents/repo";
import { getApprovalForAgent } from "../approvals/service";
import { getDb } from "../db/client";
import { action, actionVersion, challenge, execution } from "../db/schema";
import { hashInput } from "../engine/hash";
import { appBaseUrl, errorBody, errorResponse, json, rateLimit, rateLimitKey } from "../http";
import { facilitatorAddress, loadPayment, reconcilePayment } from "../x402/facilitator";
import { runLive, type RunLiveResult } from "../runtime/run-action";
import type { ActionRow, VersionRow } from "../mcp/tools";

export const REST_BODY_LIMIT = 256 * 1024;

type PaymentRow = NonNullable<Awaited<ReturnType<typeof loadPayment>>>;

async function readInput(request: Request): Promise<unknown> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > REST_BODY_LIMIT) {
    throw new PortError("payload_too_large", "The request body is too large.");
  }
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > REST_BODY_LIMIT) {
    throw new PortError("payload_too_large", "The request body is too large.");
  }
  if (text.trim() === "") {
    return {};
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new PortError("validation_failed", "The request body is not valid JSON.");
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new PortError("validation_failed", "The request body must be a JSON object.");
  }
  return parsed;
}

function movedTransaction(output: unknown): Hex | null {
  if (typeof output === "object" && output !== null && !Array.isArray(output)) {
    const transaction = Object.fromEntries(Object.entries(output)).transaction;
    if (typeof transaction === "string" && /^0x[0-9a-fA-F]{64}$/.test(transaction)) {
      return transaction as Hex;
    }
  }
  return null;
}

function withMoney(output: unknown): unknown {
  const transaction = movedTransaction(output);
  if (transaction === null || typeof output !== "object" || output === null) {
    return output;
  }
  return { ...Object.fromEntries(Object.entries(output)), transaction, explorerUrl: explorerTxUrl(transaction) };
}

async function loadTarget(ownerAddress: Address, slug: string): Promise<{ action: ActionRow; version: VersionRow }> {
  const db = await getDb();
  const rows = await db
    .select({ action, version: actionVersion })
    .from(action)
    .leftJoin(actionVersion, eq(action.currentVersionId, actionVersion.id))
    .where(and(eq(action.ownerAddress, ownerAddress), eq(action.slug, slug)))
    .limit(1);
  const row = rows[0];
  if (row === undefined || row.version === null || row.action.status === "draft") {
    throw new PortError("action_not_published", "This action is not published.");
  }
  if (row.action.status === "paused") {
    throw new PortError("action_paused", "The publisher paused this action.");
  }
  return { action: row.action, version: row.version };
}

function failureResponse(run: RunLiveResult, headers: Record<string, string> = {}): Response {
  const code: ErrorCode = run.result.error?.code ?? "internal_error";
  const message = run.result.error?.message ?? "The action failed.";
  return json(
    errorBody(code, message, code === "settlement_pending" && run.txHash !== null ? { transaction: run.txHash } : undefined),
    errorStatus(code),
    headers,
  );
}

async function freeResponse(agent: AgentRow, run: RunLiveResult): Promise<Response> {
  const { result } = run;
  if (result.status === "pending_approval") {
    const approval = result.approvalId === undefined ? null : await getApprovalForAgent(agent.id, result.approvalId);
    return json(
      {
        status: "pending_approval",
        approvalId: result.approvalId ?? "",
        summary: approval?.summary.title ?? "Waiting for the owner to approve",
        expiresAt: approval?.expiresAt ?? "",
      },
      202,
    );
  }
  if (result.status === "failed") {
    return failureResponse(run);
  }
  if (result.status === "payment_required") {
    return json(errorBody("payment_required", "This action needs a payment."), 402);
  }
  return json(withMoney(result.output ?? {}));
}

async function handleFree(
  request: Request,
  ownerAddress: Address,
  target: { action: ActionRow; version: VersionRow },
  input: unknown,
): Promise<Response> {
  const bearer = readBearer(request);
  if (bearer === null) {
    return json(errorBody("unauthorized", "A free action needs an agent key."), 401, {
      "www-authenticate": 'Bearer realm="agei"',
    });
  }
  let agent: AgentRow;
  try {
    agent = await authenticateAgentKey(bearer, ownerAddress);
  } catch (error) {
    if (isPortError(error) && error.code === "unauthorized") {
      return json(errorBody("unauthorized", error.message), 401, { "www-authenticate": 'Bearer realm="agei"' });
    }
    throw error;
  }
  rateLimitKey(`rest-key:${agent.id}`, 60, 60_000);
  if (!agent.allowedActionIds.includes(target.action.id)) {
    return json(errorBody("forbidden", "This agent may not call this action."), 403);
  }
  const run = await runLive({
    ownerAddress,
    action: target.action,
    version: target.version,
    agent,
    caller: "rest",
    input,
  });
  return freeResponse(agent, run);
}

function requiredBody(
  target: { action: ActionRow; version: VersionRow },
  url: string,
  requirements: PaymentRequirements,
  error?: string,
): PaymentRequired {
  return {
    x402Version: 2,
    ...(error === undefined ? {} : { error }),
    resource: {
      url,
      description: target.action.description.trim() === "" ? target.action.name : target.action.description.trim(),
      mimeType: "application/json",
    },
    accepts: [requirements],
  };
}

function paymentRequiredResponse(required: PaymentRequired): Response {
  return json(required, 402, { [PAYMENT_HEADERS.required]: encodeHeader(required) });
}

function settlementFor(row: PaymentRow): SettlementResponse {
  return {
    success: row.status === "settled",
    ...(row.status === "settled" ? {} : { errorReason: row.status === "failed" ? "settlement_failed" : "settlement_pending" }),
    payer: row.payer as Address,
    transaction: (row.txHash ?? "") as Hex | "",
    network: getProfile().caip2,
    amount: row.amountAtomic,
  };
}

function sameRequirements(left: PaymentRequirements, right: PaymentRequirements): boolean {
  return (
    left.scheme === right.scheme &&
    left.network === right.network &&
    sameAddress(left.asset, right.asset) &&
    left.amount === right.amount &&
    sameAddress(left.payTo, right.payTo) &&
    left.extra.resourceId.toLowerCase() === right.extra.resourceId.toLowerCase() &&
    sameAddress(left.extra.gate, right.extra.gate)
  );
}

async function issueChallenge(
  ownerAddress: Address,
  target: { action: ActionRow; version: VersionRow },
  input: unknown,
  url: string,
): Promise<Response> {
  const run = await runLive({
    ownerAddress,
    action: target.action,
    version: target.version,
    agent: null,
    caller: "rest",
    input,
  });
  if (run.result.status !== "payment_required" || run.result.requirements === undefined) {
    return run.result.status === "failed" ? failureResponse(run) : json(withMoney(run.result.output ?? {}));
  }
  const facilitator = facilitatorAddress();
  const requirements: PaymentRequirements = {
    ...run.result.requirements,
    extra: { ...run.result.requirements.extra, ...(facilitator === null ? {} : { facilitator }) },
  };
  const db = await getDb();
  await db.insert(challenge).values({
    resourceId: requirements.extra.resourceId.toLowerCase(),
    actionVersionId: target.version.id,
    inputHash: hashInput(input),
    requirements,
    expiresAt: new Date(Date.now() + (requirements.maxTimeoutSeconds + 60) * 1000),
  });
  return paymentRequiredResponse(requiredBody(target, url, requirements));
}

async function handlePaid(
  request: Request,
  ownerAddress: Address,
  target: { action: ActionRow; version: VersionRow },
  input: unknown,
  url: string,
): Promise<Response> {
  const header = request.headers.get(PAYMENT_HEADERS.signature);
  if (header === null) {
    return issueChallenge(ownerAddress, target, input, url);
  }
  const payload: PaymentPayload = decodeHeader(header, paymentPayloadSchema);
  const resourceId = payload.accepted.extra.resourceId.toLowerCase();
  const db = await getDb();
  const challenges = await db.select().from(challenge).where(eq(challenge.resourceId, resourceId)).limit(1);
  const stored = challenges[0];
  if (stored === undefined || stored.actionVersionId !== target.version.id) {
    throw new PortError("resource_mismatch", "This payment was signed for a different request. Ask for a new price first.");
  }
  if (stored.inputHash !== hashInput(input)) {
    throw new PortError("resource_mismatch", "The request body does not match the one this payment was signed for.");
  }
  const requirements = paymentRequirementsSchema.parse(stored.requirements);
  if (!sameRequirements(payload.accepted, requirements)) {
    throw new PortError("resource_mismatch", "The payment terms do not match this request.");
  }
  const existingPayment = await loadPayment(resourceId);
  if (existingPayment === null && stored.expiresAt.getTime() <= Date.now()) {
    await db.update(challenge).set({ status: "expired" }).where(eq(challenge.resourceId, resourceId));
    throw new PortError("intent_expired", "This payment request expired. Ask for a new price and sign again.");
  }
  const executions = await db.select().from(execution).where(eq(execution.resourceId, resourceId)).limit(1);
  const previous = executions[0];
  if (previous !== undefined && (previous.status === "succeeded" || previous.status === "failed" || previous.status === "rejected")) {
    const settled = existingPayment === null ? null : await reconcilePayment(existingPayment);
    const headers: Record<string, string> = settled === null ? {} : { [PAYMENT_HEADERS.response]: encodeHeader(settlementFor(settled)) };
    if (previous.status === "succeeded") {
      return json(previous.outputSummary ?? {}, 200, headers);
    }
    const code = (previous.errorCode ?? "internal_error") as ErrorCode;
    return json(errorBody(code, "This request already finished with an error."), errorStatus(code), headers);
  }
  const run = await runLive({
    ownerAddress,
    action: target.action,
    version: target.version,
    agent: null,
    caller: "rest",
    input,
    resourceId: requirements.extra.resourceId,
    payment: payload,
    reuseExecutionId: previous?.id,
  });
  const headers: Record<string, string> =
    run.result.payment === undefined ? {} : { [PAYMENT_HEADERS.response]: encodeHeader(run.result.payment) };
  if (run.result.status === "succeeded") {
    return json(run.result.output ?? {}, 200, headers);
  }
  if (run.status === "payment_required") {
    return paymentRequiredResponse(requiredBody(target, url, requirements, run.result.error?.code));
  }
  if (run.result.status === "failed") {
    return failureResponse(run, headers);
  }
  return json(errorBody("internal_error", "The action ended in an unexpected state."), 500, headers);
}

export async function handleRest(request: Request, ownerKey: string, actionSlug: string): Promise<Response> {
  try {
    if (!isAddress(ownerKey) || !SLUG_PATTERN.test(actionSlug)) {
      throw new PortError("not_found", "There is no action at this address.");
    }
    rateLimit(request, "rest-ip", 300, 60_000);
    const ownerAddress = toAddress(ownerKey);
    const input = await readInput(request);
    const target = await loadTarget(ownerAddress, actionSlug);
    const url = `${appBaseUrl(request)}/api/a/${ownerAddress}/${actionSlug}`;
    if (target.version.pricing === null) {
      return await handleFree(request, ownerAddress, target, input);
    }
    return await handlePaid(request, ownerAddress, target, input, url);
  } catch (error) {
    return errorResponse(error);
  }
}
