import {
  type Address,
  CHALLENGE_TTL_SECONDS,
  formatQusdc,
  getProfile,
  type Hex,
  isErrorCode,
  parseQusdc,
  PortError,
  type PaymentRequirements,
} from "@agei/shared";
import { defineOperation, fail, type OpContext, type OpOutcome } from "../engine/operation";
import { challengeResourceId } from "../engine/hash";
import { officialToken } from "./helpers";

function sameHex(left: string, right: string): boolean {
  return left.toLowerCase() === right.toLowerCase();
}

export function requirementsFor(args: {
  amountAtomic: bigint;
  payTo: Address;
  resourceId: Hex;
}): PaymentRequirements {
  const profile = getProfile();
  if (profile.gate === null) {
    throw new PortError("rpc_unavailable", "The network is not ready: the Agei Gate is not deployed yet.");
  }
  return {
    scheme: "exact",
    network: profile.caip2,
    asset: officialToken("QUSDC"),
    amount: args.amountAtomic.toString(),
    payTo: args.payTo,
    maxTimeoutSeconds: CHALLENGE_TTL_SECONDS,
    extra: {
      assetTransferMethod: "qie-gate",
      gate: profile.gate,
      name: "AgeiGate",
      version: "1",
      resourceId: args.resourceId,
    },
  };
}

function reasonToCode(reason: string | undefined, fallback: "invalid_signature" | "settlement_failed") {
  return reason !== undefined && isErrorCode(reason) ? reason : fallback;
}

async function charge(ctx: OpContext, requirements: PaymentRequirements): Promise<OpOutcome<unknown>> {
  const payment = ctx.payment;
  if (payment === undefined) {
    return { ok: "payment_required", requirements };
  }
  if (!sameHex(payment.accepted.extra.resourceId, requirements.extra.resourceId)) {
    return fail("resource_mismatch", "This payment was signed for a different request.");
  }
  const verification = await ctx.ports.facilitator.verify(payment, requirements);
  if (!verification.isValid) {
    return fail(
      reasonToCode(verification.invalidReason, "invalid_signature"),
      "The payment could not be verified, so nothing was run.",
    );
  }
  const settlement = await ctx.ports.facilitator.settle(payment, requirements);
  if (!settlement.success) {
    if (settlement.errorReason === "settlement_pending" && settlement.transaction !== "") {
      return {
        ok: false,
        error: {
          code: "settlement_pending",
          message: "The payment was sent and is waiting for confirmation. Retry with the same request.",
        },
        payment: settlement,
      };
    }
    return {
      ok: false,
      error: {
        code: reasonToCode(settlement.errorReason, "settlement_failed"),
        message: "The payment could not be settled, so nothing was run.",
      },
      payment: settlement,
    };
  }
  return {
    ok: true,
    payment: settlement,
    output: {
      payer: settlement.payer ?? verification.payer ?? payment.payload.intent.agent,
      amountAtomic: requirements.amount,
      transaction: settlement.transaction,
      network: settlement.network,
    },
  };
}

export const x402PaymentOperation = defineOperation({
  nodeType: "x402_payment",
  kind: "read",
  template: null,
  validate: () => [],
  summarize(config) {
    return `Charge ${config.amount} QUSDC per call`;
  },
  async run(ctx, config) {
    const amountAtomic = parseQusdc(config.amount);
    const payTo = (config.payTo === "owner" ? ctx.ownerAddress : config.payTo.toLowerCase()) as Address;
    if (ctx.mode === "test") {
      return {
        ok: true,
        simulated: true,
        output: {
          payer: null,
          amountAtomic: amountAtomic.toString(),
          transaction: null,
          network: getProfile().caip2,
        },
        outputSummary: {
          message: `Would charge ${formatQusdc(amountAtomic)} QUSDC. Nothing was paid.`,
          payTo,
          amountAtomic: amountAtomic.toString(),
        },
      };
    }
    const resourceId = ctx.resourceId ?? challengeResourceId(ctx.actionVersionId, ctx.inputHash as Hex);
    return charge(ctx, requirementsFor({ amountAtomic, payTo, resourceId }));
  },
});
