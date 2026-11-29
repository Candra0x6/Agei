import { guarded, json } from "../http";
import { requireSession } from "../auth/session";
import {
  connectIntegration,
  disconnectIntegration,
  listIntegrations,
  parseIntegrationId,
  refreshIntegration,
} from "./service";

export const listIntegrationsHandler = guarded(async (request: Request) => {
  const session = await requireSession(request);
  return json(await listIntegrations(session.address));
});

export const connectIntegrationHandler = guarded(async (request: Request, id: string) => {
  const session = await requireSession(request);
  return json(await connectIntegration(session.address, parseIntegrationId(id)));
});

export const disconnectIntegrationHandler = guarded(async (request: Request, id: string) => {
  const session = await requireSession(request);
  return json(await disconnectIntegration(session.address, parseIntegrationId(id)));
});

export const refreshIntegrationHandler = guarded(async (request: Request, id: string) => {
  const session = await requireSession(request);
  return json(await refreshIntegration(session.address, parseIntegrationId(id)));
});
