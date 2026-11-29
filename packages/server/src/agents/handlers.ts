import type { AgentTool } from "@agei/shared";
import { requireSession } from "../auth/session";
import { appBaseUrl, guarded, json, parseWith, readJson } from "../http";
import { publicTool, toolsForAgent } from "../mcp/tools";
import { loadAgentRow } from "./repo";
import {
  createAgent,
  createAgentBody,
  getAgent,
  getPermissions,
  listAgents,
  patchAgent,
  patchAgentBody,
  regenerateAgentKey,
  revokeAgent,
  syncAgent,
} from "./service";

export const listAgentsHandler = guarded(async (request: Request) => {
  const session = await requireSession(request);
  return json(await listAgents(session.address, appBaseUrl(request)));
});

export const createAgentHandler = guarded(async (request: Request) => {
  const session = await requireSession(request);
  const body = parseWith(createAgentBody, await readJson(request, 64_000));
  return json(await createAgent(session.address, body, appBaseUrl(request)), 201);
});

export const getAgentHandler = guarded(async (request: Request, id: string) => {
  const session = await requireSession(request);
  return json(await getAgent(session.address, id, appBaseUrl(request)));
});

export const patchAgentHandler = guarded(async (request: Request, id: string) => {
  const session = await requireSession(request);
  const body = parseWith(patchAgentBody, await readJson(request, 16_000));
  return json(await patchAgent(session.address, id, body, appBaseUrl(request)));
});

export const agentPermissionsHandler = guarded(async (request: Request, id: string) => {
  const session = await requireSession(request);
  return json(await getPermissions(session.address, id, appBaseUrl(request)));
});

export const syncAgentHandler = guarded(async (request: Request, id: string) => {
  const session = await requireSession(request);
  return json(await syncAgent(session.address, id, appBaseUrl(request)));
});

export const revokeAgentHandler = guarded(async (request: Request, id: string) => {
  const session = await requireSession(request);
  return json(await revokeAgent(session.address, id, appBaseUrl(request)));
});

export const regenerateKeyHandler = guarded(async (request: Request, id: string) => {
  const session = await requireSession(request);
  return json(await regenerateAgentKey(session.address, id, appBaseUrl(request)));
});

export const agentToolsHandler = guarded(async (request: Request, id: string) => {
  const session = await requireSession(request);
  const row = await loadAgentRow(session.address, id);
  const tools: AgentTool[] = (await toolsForAgent(row)).map(publicTool);
  return json({ url: `${appBaseUrl(request)}/api/mcp/${row.ownerAddress}`, tools });
});
