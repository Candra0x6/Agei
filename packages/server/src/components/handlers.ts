import { COMPONENTS, componentDescriptorSchema, withLocks } from "@agei/shared";
import { getSession } from "../auth/session";
import { guarded, json, rateLimit } from "../http";
import { connectedIntegrationIds } from "../integrations/service";

export const listComponentsHandler = guarded(async (request: Request) => {
  rateLimit(request, "components", 120, 60_000);
  const session = await getSession(request);
  const connected = session === null ? [] : await connectedIntegrationIds(session.address);
  return json(withLocks(COMPONENTS, connected).map((component) => componentDescriptorSchema.parse(component)));
});
