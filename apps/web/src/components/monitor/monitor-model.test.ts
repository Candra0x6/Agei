import { describe, expect, it } from "vitest";
import type { ExecutionSummary } from "@/lib/contracts";
import { computeStats, liveCalls } from "./monitor-model";

const NOW = Date.parse("2026-11-29T10:30:00.000Z");

function execution(id: string, status: ExecutionSummary["status"], paid = false): ExecutionSummary {
  return {
    id,
    actionId: "a1",
    actionName: "Wallet Insight",
    startedAt: "2026-11-29T10:20:00.000Z",
    durationMs: 10,
    status,
    caller: "rest",
    paid,
    amountAtomic: null,
    payer: null,
    txHash: null,
    errorCode: null,
    nodeTypes: [],
    agentId: null,
    agentLabel: null,
    via: null,
    approvalId: null,
    summary: null,
  };
}

describe("x402 challenge rows", () => {
  const rows = [execution("challenge", "payment_required"), execution("paid", "succeeded", true)];

  it("keeps the unpaid 402 challenge out of the calls feed", () => {
    expect(liveCalls(rows).map((row) => row.id)).toEqual(["paid"]);
  });

  it("does not count the challenge as a call or a failure", () => {
    const stats = computeStats(rows, NOW);
    expect(stats.calls).toBe(1);
    expect(stats.failed).toBe(0);
    expect(stats.successRate).toBe(1);
  });

  it("still counts a real failure", () => {
    const stats = computeStats([...rows, execution("boom", "failed")], NOW);
    expect(stats.calls).toBe(2);
    expect(stats.failed).toBe(1);
  });
});
