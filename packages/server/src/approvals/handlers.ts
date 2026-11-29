import { z } from "zod";
import { requireSession } from "../auth/session";
import { guarded, json, parseWith, readJson } from "../http";
import { approveApproval, listApprovals, prepareApproval, rejectApproval } from "./service";

const approveBody = z.object({ signature: z.string().regex(/^0x[0-9a-fA-F]{130}$/) });

export const listApprovalsHandler = guarded(async (request: Request) => {
  const session = await requireSession(request);
  const status = new URL(request.url).searchParams.get("status") === "all" ? "all" : "pending";
  return json(await listApprovals(session.address, status));
});

export const prepareApprovalHandler = guarded(async (request: Request, id: string) => {
  const session = await requireSession(request);
  return json(await prepareApproval(session.address, id));
});

export const approveApprovalHandler = guarded(async (request: Request, id: string) => {
  const session = await requireSession(request);
  const body = parseWith(approveBody, await readJson(request, 4_000));
  return json(await approveApproval(session.address, id, body.signature as `0x${string}`));
});

export const rejectApprovalHandler = guarded(async (request: Request, id: string) => {
  const session = await requireSession(request);
  return json(await rejectApproval(session.address, id));
});
