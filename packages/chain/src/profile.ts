import { type Address, getProfile, PortError, type ResolvedProfile } from "@agei/shared";

export { explorerAddressUrl, explorerTxUrl, getProfile, NETWORK_PROFILES } from "@agei/shared";
export type { NetworkProfile, ResolvedProfile } from "@agei/shared";

export type ReadyProfile = ResolvedProfile & { gate: Address };

export function assertGateReady(profile: ResolvedProfile = getProfile()): ReadyProfile {
  if (!profile.isReady || profile.gate === null) {
    throw new PortError(
      "internal_error",
      `AgeiGate is not ready on QIE ${profile.name}: missing ${profile.missing.join(", ") || "configuration"}.`,
    );
  }
  return { ...profile, gate: profile.gate };
}

export function requireGate(profile: ResolvedProfile = getProfile()): Address {
  return assertGateReady(profile).gate;
}
