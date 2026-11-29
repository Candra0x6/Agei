import type { Address, AgentGrantParams, TxRequest } from "@/lib/contracts";
import type { ChainPort } from "@/lib/ports/types";
import { diffAddresses } from "./grant-form";

export type GrantStep = { id: string; label: string; request: TxRequest };

export type PreviousLists = { recipients: readonly Address[]; assetsOut: readonly Address[] };

export type GrantStepsArgs = {
  delegate: Address;
  label: string;
  grant: AgentGrantParams;
  previous: PreviousLists | null;
};

export type GrantRemovals = { recipients: Address[]; assetsOut: Address[] };

export function grantRemovals(grant: AgentGrantParams, previous: PreviousLists | null): GrantRemovals {
  if (previous === null) {
    return { recipients: [], assetsOut: [] };
  }
  return {
    recipients: diffAddresses(previous.recipients, grant.recipients).remove,
    assetsOut: diffAddresses(previous.assetsOut, grant.assetsOut).remove,
  };
}

export function buildGrantSteps(chain: ChainPort, args: GrantStepsArgs): GrantStep[] {
  const steps: GrantStep[] = [
    {
      id: "grant",
      label: "Permissions",
      request: chain.buildSetGrant({ agent: args.delegate, grant: args.grant, label: args.label }),
    },
  ];
  const removals = grantRemovals(args.grant, args.previous);
  for (const recipient of removals.recipients) {
    steps.push({
      id: `recipient-${recipient}`,
      label: "Remove recipient",
      request: chain.buildSetRecipient({ agent: args.delegate, recipient, allowed: false }),
    });
  }
  for (const asset of removals.assetsOut) {
    steps.push({
      id: `asset-${asset}`,
      label: "Remove output asset",
      request: chain.buildSetAssetOut({ agent: args.delegate, asset, allowed: false }),
    });
  }
  return steps;
}
