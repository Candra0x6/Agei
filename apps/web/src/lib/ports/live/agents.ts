import { z } from "zod";
import { agentPermissionsSchema, agentSchema, agentToolSchema } from "@/lib/contracts";
import type { ApiPort } from "../types";
import { pathId, requestJson } from "./http";

const secretSchema = z.object({ agent: agentSchema, key: z.string().nullable() });
const toolsSchema = z.object({ url: z.string(), tools: z.array(agentToolSchema) });

export type LiveAgents = ApiPort["agents"];

export function createLiveAgents(): LiveAgents {
  return {
    list: () => requestJson("/agents", z.array(agentSchema)),
    create: (args) => requestJson("/agents", secretSchema, { method: "POST", body: args }),
    patch: (id, args) => requestJson(`/agents/${pathId(id)}`, agentSchema, { method: "PATCH", body: args }),
    permissions: (id) => requestJson(`/agents/${pathId(id)}/permissions`, agentPermissionsSchema),
    sync: (id) => requestJson(`/agents/${pathId(id)}/sync`, agentSchema, { method: "POST" }),
    revoke: (id) => requestJson(`/agents/${pathId(id)}/revoke`, agentSchema, { method: "POST" }),
    regenerateKey: (id) => requestJson(`/agents/${pathId(id)}/regenerate-key`, secretSchema, { method: "POST" }),
    tools: (id) => requestJson(`/agents/${pathId(id)}/tools`, toolsSchema),
  };
}
