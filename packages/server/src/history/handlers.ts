import type { AnalyticsRange, ExecutionStatus } from "@agei/shared";
import { PortError } from "@agei/shared";
import { requireSession } from "../auth/session";
import { guarded, json } from "../http";
import { getAnalytics, getExecution, listExecutions } from "./service";

function param(url: URL, name: string): string | undefined {
  const value = url.searchParams.get(name);
  return value === null || value === "" ? undefined : value;
}

export const listExecutionsHandler = guarded(async (request: Request) => {
  const session = await requireSession(request);
  const url = new URL(request.url);
  const limitText = param(url, "limit");
  const limit = limitText === undefined ? undefined : Number(limitText);
  if (limit !== undefined && !Number.isInteger(limit)) {
    throw new PortError("validation_failed", "The limit must be a whole number.");
  }
  const paid = param(url, "paid");
  return json(
    await listExecutions(session.address, {
      actionId: param(url, "actionId"),
      agentId: param(url, "agentId"),
      status: param(url, "status") as ExecutionStatus | undefined,
      paid: paid === undefined ? undefined : paid === "true",
      from: param(url, "from"),
      to: param(url, "to"),
      cursor: param(url, "cursor"),
      limit,
    }),
  );
});

export const getExecutionHandler = guarded(async (request: Request, id: string) => {
  const session = await requireSession(request);
  return json(await getExecution(session.address, id));
});

export const analyticsHandler = guarded(async (request: Request) => {
  const session = await requireSession(request);
  const range = param(new URL(request.url), "range") ?? "7d";
  if (range !== "7d" && range !== "30d") {
    throw new PortError("validation_failed", "The range must be 7d or 30d.");
  }
  const typed: AnalyticsRange = range;
  return json(await getAnalytics(session.address, typed));
});
