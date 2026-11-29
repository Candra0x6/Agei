import { getChainReader } from "../ports/chain";
import { getProfile } from "@agei/shared";
import type { IntegrationAdapter } from "./adapter";
import { createAdapters } from "./integrations";

export function getAdapters(): IntegrationAdapter[] {
  return createAdapters({ chain: getChainReader, profile: getProfile });
}
