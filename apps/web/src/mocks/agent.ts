import {
  type Address,
  encodeHeader,
  formatQusdcCompact,
  MOCK_STUDIO_ORIGIN,
  paymentRequiredSchema,
  shortAddress,
  shortHash,
} from "@/lib/contracts";
import { callRest } from "./mcp";
import { clock } from "./clock";
import { signPayment } from "./facilitator";
import { getWorld } from "./store";

export type AgentPayer =
  | { kind: "delegate"; owner: Address; delegate: Address }
  | { kind: "self"; owner: Address };

export type AgentLineKind = "step" | "ok" | "error";

export type AgentLine = { kind: AgentLineKind; text: string };

export type AgentRunArgs = {
  actionId: string;
  payer: AgentPayer;
  input: unknown;
  repeat: 1 | 3;
  onLine: (line: AgentLine) => void;
  signal?: AbortSignal;
};

export type AgentTarget = { url: string; slug: string; owner: Address; actionName: string; paid: boolean };

export function targetFor(actionId: string): AgentTarget | null {
  const world = getWorld();
  const action = world.actions.find((candidate) => candidate.id === actionId);
  if (!action || action.status !== "published") {
    return null;
  }
  return {
    url: `${MOCK_STUDIO_ORIGIN}/api/a/${action.ownerAddress}/${action.slug}`,
    slug: action.slug,
    owner: action.ownerAddress,
    actionName: action.name,
    paid: action.pricing !== null,
  };
}

const MAX_SETTLEMENT_POLLS = 4;

export async function runAgent(args: AgentRunArgs): Promise<void> {
  const line = (kind: AgentLineKind, text: string) => args.onLine({ kind, text });
  const target = targetFor(args.actionId);
  if (!target) {
    line("error", "That action is not published any more.");
    return;
  }
  if (!target.paid) {
    line("error", "This action is free, so it needs an agent key and not an x402 payment. Pick a paid action.");
    return;
  }
  const agent = args.payer.kind === "self" ? args.payer.owner : args.payer.delegate;
  for (let call = 1; call <= args.repeat; call += 1) {
    if (args.signal?.aborted) {
      return;
    }
    line("step", `call ${call} of ${args.repeat}: POST ${target.url}`);
    const unpaid = await callRest({ owner: target.owner, slug: target.slug, input: args.input });
    if (unpaid.status !== 402) {
      line("error", `unexpected HTTP ${unpaid.status} before payment: ${JSON.stringify(unpaid.body)}`);
      return;
    }
    const parsed = paymentRequiredSchema.safeParse(unpaid.body);
    const requirements = parsed.success ? parsed.data.accepts[0] : undefined;
    if (!requirements) {
      line("error", "internal_error the server sent no payment requirements.");
      return;
    }
    line(
      "step",
      `402 payment_required ${formatQusdcCompact(requirements.amount)} QUSDC to ${shortAddress(requirements.payTo)} (resource ${shortHash(requirements.extra.resourceId)})`,
    );
    const payment = signPayment(requirements, { owner: args.payer.owner, agent, nowSeconds: clock.nowSeconds() });
    line(
      "step",
      `intent signed by ${shortAddress(agent)} for ${formatQusdcCompact(requirements.amount)} QUSDC, PAYMENT-SIGNATURE ${encodeHeader(payment).slice(0, 20)}…`,
    );
    for (let attempt = 1; attempt <= MAX_SETTLEMENT_POLLS; attempt += 1) {
      const paid = await callRest({ owner: target.owner, slug: target.slug, input: args.input, payment });
      if (paid.status === 200) {
        const settlement = paid.settlement;
        line(
          "ok",
          `settled ${formatQusdcCompact(settlement?.amount ?? requirements.amount)} QUSDC tx ${settlement?.transaction ? shortHash(settlement.transaction) : "none"}`,
        );
        line("ok", `result ${JSON.stringify(paid.body)}`);
        break;
      }
      const code = errorCodeOf(paid.body);
      if (code === "settlement_pending" && attempt < MAX_SETTLEMENT_POLLS) {
        line("step", `settlement_pending tx ${paid.settlement?.transaction ? shortHash(paid.settlement.transaction) : "none"}, retrying with the same payment`);
        continue;
      }
      line("error", `${code ?? `http_${paid.status}`} ${messageOf(paid.body)}`.trim());
      return;
    }
  }
}

function errorCodeOf(body: unknown): string | null {
  if (typeof body !== "object" || body === null) {
    return null;
  }
  const error = Object.fromEntries(Object.entries(body)).error;
  if (typeof error !== "object" || error === null) {
    return null;
  }
  const code = Object.fromEntries(Object.entries(error)).code;
  return typeof code === "string" ? code : null;
}

function messageOf(body: unknown): string {
  if (typeof body !== "object" || body === null) {
    return "";
  }
  const error = Object.fromEntries(Object.entries(body)).error;
  if (typeof error !== "object" || error === null) {
    return "";
  }
  const message = Object.fromEntries(Object.entries(error)).message;
  return typeof message === "string" ? message : "";
}
