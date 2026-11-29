import { type ExecutionSpec, isAddress, specWould, type WouldExecute } from "@agei/shared";
import { defineOperation, fail, type OpOutcome } from "../engine/operation";
import { amountIssue, officialToken, parseAmount } from "./helpers";

export const qusdcTransferOperation = defineOperation({
  nodeType: "qusdc_transfer",
  kind: "write",
  template: "transfer",
  validate(config) {
    const issues = [];
    if (!isAddress(config.to)) {
      issues.push({ path: "to", message: `"${config.to}" is not a valid recipient address` });
    }
    if (parseAmount(config.amount) === null) {
      issues.push(amountIssue("amount"));
    }
    return issues;
  },
  summarize(config) {
    return `Send ${config.amount} QUSDC to ${config.to}`;
  },
  async run(ctx, config): Promise<OpOutcome<unknown>> {
    const amount = parseAmount(config.amount);
    if (amount === null || !isAddress(config.to)) {
      return fail("validation_failed", "The recipient or the amount is not valid.");
    }
    const spec: ExecutionSpec = {
      template: "transfer",
      token: officialToken("QUSDC"),
      recipient: config.to.toLowerCase() as `0x${string}`,
      amountAtomic: amount,
    };
    const executorContext = {
      ownerAddress: ctx.ownerAddress,
      agentId: ctx.agentId,
      executionId: ctx.executionId,
      nodeId: ctx.nodeId,
    };
    if (ctx.mode === "test") {
      const decision = ctx.agentId === null ? undefined : await ctx.ports.executor.simulate(spec, executorContext);
      const would: WouldExecute = {
        template: "transfer",
        summary: specWould(spec),
        ...(decision ? { decision } : {}),
      };
      return {
        ok: true,
        simulated: true,
        output: {
          simulated: true,
          wouldExecute: would,
          status: "simulated",
          transaction: null,
          amountAtomic: amount.toString(),
          recipient: spec.recipient,
        },
        outputSummary: {
          simulated: true,
          message: `${specWould(spec)}. Nothing was moved.`,
          ...(decision ? { decision } : {}),
        },
      };
    }
    const outcome = await ctx.ports.executor.submit(spec, executorContext);
    if (outcome.status === "pending_approval") {
      return { ok: "pending_approval", approvalId: outcome.approvalId };
    }
    if (outcome.status === "rejected") {
      return fail(outcome.code, outcome.message);
    }
    return {
      ok: true,
      output: {
        status: "executed",
        transaction: outcome.transaction,
        amountAtomic: amount.toString(),
        recipient: spec.recipient,
      },
    };
  },
});
