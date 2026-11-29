import { z } from "zod";
import {
  actionSchema,
  actionSummarySchema,
  actionVersionSchema,
  comingSoonSchema,
  componentDescriptorSchema,
  integrationViewSchema,
  PortError,
  toAddress,
  traceEventSchema,
  type TraceEvent,
} from "@/lib/contracts";
import type { ApiPort, RunTestArgs } from "../types";
import { ApiError, isAbort, networkError } from "./api-error";
import { pathId, requestJson, requestVoid, send } from "./http";
import { createLiveAgents } from "./agents";
import { createLiveApprovals } from "./approvals";
import { createLiveHistory } from "./history";
import { assertServerNetwork } from "./server-network";

const nonceSchema = z.object({ nonce: z.string(), message: z.string() });
const sessionSchema = z.object({ address: z.string() });
const draftSchema = z.object({ revision: z.number().int().nonnegative() });
const listingSchema = z.object({
  integrations: z.array(integrationViewSchema),
  comingSoon: z.array(comingSoonSchema),
});

export type LiveApi = ApiPort;

function notEnabled(what: string): PortError {
  return new PortError("validation_failed", `${what} is not enabled on this deployment yet.`);
}

function parseTraceLine(line: string): TraceEvent {
  let payload: unknown;
  try {
    payload = JSON.parse(line);
  } catch {
    throw new ApiError("internal_error", "The test run sent a line Agei could not read.");
  }
  const parsed = traceEventSchema.safeParse(payload);
  if (!parsed.success) {
    throw new ApiError("internal_error", "The test run sent an event in an unexpected format.", {
      details: parsed.error.issues.slice(0, 5).map((issue) => ({ path: issue.path.join("."), message: issue.message })),
    });
  }
  return parsed.data;
}

async function* streamTest(id: string, args: RunTestArgs, signal?: AbortSignal): AsyncGenerator<TraceEvent> {
  const response = await send(`/actions/${pathId(id)}/test`, { method: "POST", body: args, signal });
  if (response.body === null) {
    throw new ApiError("internal_error", "The test run returned no stream.");
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let finished = false;
  try {
    while (true) {
      let chunk: ReadableStreamReadResult<Uint8Array>;
      try {
        chunk = await reader.read();
      } catch (error) {
        throw isAbort(error) ? error : networkError(error);
      }
      if (chunk.done) {
        break;
      }
      buffer += decoder.decode(chunk.value, { stream: true });
      let newline = buffer.indexOf("\n");
      while (newline >= 0) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        if (line !== "") {
          const event = parseTraceLine(line);
          finished = finished || event.type === "done";
          yield event;
        }
        newline = buffer.indexOf("\n");
      }
    }
    const tail = (buffer + decoder.decode()).trim();
    if (tail !== "") {
      const event = parseTraceLine(tail);
      finished = finished || event.type === "done";
      yield event;
    }
  } finally {
    void reader.cancel().catch(() => undefined);
  }
  if (!finished) {
    throw new ApiError("network_error", "The test run ended before it reported a result. Run it again.");
  }
}

export function createLiveApi(): LiveApi {
  const history = createLiveHistory();
  return {
    agents: createLiveAgents(),
    approvals: createLiveApprovals(),
    executions: history.executions,
    analytics: history.analytics,
    dex: history.dex,
    secrets: {
      list: () => Promise.reject(notEnabled("Secrets")),
      put: () => Promise.reject(notEnabled("Secrets")),
      delete: () => Promise.reject(notEnabled("Secrets")),
    },
    auth: {
      async nonce(address) {
        const challenge = await requestJson("/auth/nonce", nonceSchema, { method: "POST", body: { address } });
        assertServerNetwork(challenge.message);
        return challenge;
      },
      verify: ({ address, message, signature }) =>
        requestVoid("/auth/verify", { method: "POST", body: { address, message, signature } }),
      logout: () => requestVoid("/auth/logout", { method: "POST" }),
      async session() {
        try {
          const session = await requestJson("/auth/session", sessionSchema);
          return { address: toAddress(session.address) };
        } catch (error) {
          if (error instanceof PortError && error.code === "unauthorized") {
            return null;
          }
          throw error;
        }
      },
    },
    components: () => requestJson("/components", z.array(componentDescriptorSchema)),
    integrations: {
      list: () => requestJson("/integrations", listingSchema),
      connect: (id) => requestJson(`/integrations/${pathId(id)}/connect`, integrationViewSchema, { method: "POST" }),
      disconnect: (id) => requestJson(`/integrations/${pathId(id)}/disconnect`, integrationViewSchema, { method: "POST" }),
      refresh: (id) => requestJson(`/integrations/${pathId(id)}/refresh`, integrationViewSchema, { method: "POST" }),
    },
    actions: {
      list: () => requestJson("/actions", z.array(actionSummarySchema)),
      create: (args) => requestJson("/actions", actionSchema, { method: "POST", body: args }),
      get: (id) => requestJson(`/actions/${pathId(id)}`, actionSchema),
      saveDraft: (id, args) => requestJson(`/actions/${pathId(id)}/draft`, draftSchema, { method: "PUT", body: args }),
      patch: (id, args) => requestJson(`/actions/${pathId(id)}`, actionSchema, { method: "PATCH", body: args }),
      duplicate: () => Promise.reject(notEnabled("Duplicating an action")),
      remove: () => Promise.reject(notEnabled("Deleting an action")),
    },
    test: streamTest,
    publish: {
      publish: (id) => requestJson(`/actions/${pathId(id)}/publish`, actionVersionSchema, { method: "POST" }),
      pause: (id) => requestJson(`/actions/${pathId(id)}/pause`, actionSchema, { method: "POST" }),
      resume: (id) => requestJson(`/actions/${pathId(id)}/resume`, actionSchema, { method: "POST" }),
      unpublish: (id) => requestJson(`/actions/${pathId(id)}/unpublish`, actionSchema, { method: "POST" }),
      versions: (id) => requestJson(`/actions/${pathId(id)}/versions`, z.array(actionVersionSchema)),
    },
  };
}
