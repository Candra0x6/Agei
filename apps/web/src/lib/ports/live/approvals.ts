import { z } from "zod";
import { type Approval, approvalSchema, approvalSummarySchema, PortError } from "@/lib/contracts";
import type { ApiPort } from "../types";
import { pathId, requestJson } from "./http";

const POLL_INTERVAL_MS = 2_000;
const POLL_BUDGET_MS = 100_000;

const prepareSchema = z.object({
  typedData: z.object({
    domain: z.looseObject({}),
    types: z.looseObject({}),
    primaryType: z.literal("Intent"),
    message: z.looseObject({}),
    summary: approvalSummarySchema,
  }),
  validBefore: z.number().int().nonnegative(),
});

export type LiveApprovals = ApiPort["approvals"];

function pause(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function listApprovals(status: "pending" | "all"): Promise<Approval[]> {
  return requestJson(`/approvals?status=${status}`, z.array(approvalSchema));
}

async function settle(approval: Approval): Promise<Approval> {
  if (approval.status !== "pending" || approval.txHash === null) {
    return approval;
  }
  const deadline = Date.now() + POLL_BUDGET_MS;
  while (Date.now() < deadline) {
    await pause(POLL_INTERVAL_MS);
    const current = (await listApprovals("all")).find((candidate) => candidate.id === approval.id);
    if (current !== undefined && current.status !== "pending") {
      return current;
    }
  }
  throw new PortError("settlement_pending", "The approval was sent to QIE and is still confirming.", {
    details: { approvalId: approval.id, txHash: approval.txHash },
  });
}

export function createLiveApprovals(): LiveApprovals {
  return {
    list: (status = "pending") => listApprovals(status),
    prepare: (id) => requestJson(`/approvals/${pathId(id)}/prepare`, prepareSchema, { method: "POST" }),
    async approve(id, args) {
      const approval = await requestJson(`/approvals/${pathId(id)}/approve`, approvalSchema, {
        method: "POST",
        body: args,
      });
      return settle(approval);
    },
    reject: (id) => requestJson(`/approvals/${pathId(id)}/reject`, approvalSchema, { method: "POST" }),
  };
}
