import { z } from "zod";
import {
  analyticsSchema,
  executionDetailSchema,
  executionSummarySchema,
  type ExecutionPage,
  type ListExecutionsFilters,
  swapQuoteSchema,
} from "@/lib/contracts";
import type { ApiPort } from "../types";
import { pathId, requestJson } from "./http";

const pageSchema = z.object({
  items: z.array(executionSummarySchema),
  nextCursor: z.string().nullish(),
});

export type LiveHistory = Pick<ApiPort, "executions" | "analytics" | "dex">;

function executionsQuery(filters: ListExecutionsFilters): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined) {
      params.set(key, String(value));
    }
  }
  const text = params.toString();
  return text === "" ? "" : `?${text}`;
}

export function createLiveHistory(): LiveHistory {
  return {
    executions: {
      async list(filters) {
        const page = await requestJson(`/executions${executionsQuery(filters)}`, pageSchema);
        const result: ExecutionPage = { items: page.items };
        if (page.nextCursor) {
          result.nextCursor = page.nextCursor;
        }
        return result;
      },
      get: (id) => requestJson(`/executions/${pathId(id)}`, executionDetailSchema),
    },
    analytics({ actionId, range }) {
      const params = new URLSearchParams({ range });
      if (actionId !== undefined) {
        params.set("actionId", actionId);
      }
      return requestJson(`/analytics?${params.toString()}`, analyticsSchema);
    },
    dex: {
      quote: ({ amountInAtomic, slippageBps }) =>
        requestJson("/dex/quote", swapQuoteSchema, {
          method: "POST",
          body: { amountInAtomic: amountInAtomic.toString(), slippageBps },
        }),
    },
  };
}
