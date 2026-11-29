import { getProfile, INTEGRATION_BY_ID, type ResolvedProfile } from "@agei/shared";
import type { ChainReader } from "../ports/chain";
import type { IntegrationAdapter, StatusContext, StatusResult } from "./adapter";
import { x402PaymentOperation } from "./http-x402";
import { apiRequestOperation, qieIdOperation, x402CallOperation } from "./not-enabled";
import { qieWalletOperation } from "./qie-wallet";
import { qiedexQuoteOperation, qiedexSwapOperation } from "./qiedex";
import { qusdcTransferOperation } from "./qusdc";

export type AdapterDeps = {
  chain: () => ChainReader | null;
  profile: () => ResolvedProfile;
};

function toggleStatus(ctx: StatusContext): StatusResult {
  return ctx.connected ? { status: "connected" } : { status: "not_connected" };
}

export function createAdapters(deps: AdapterDeps = { chain: () => null, profile: getProfile }): IntegrationAdapter[] {
  const qieWallet: IntegrationAdapter = {
    descriptor: INTEGRATION_BY_ID.qie_wallet,
    operations: [qieWalletOperation],
    async status(ctx) {
      return ctx.connected
        ? { status: "connected", detail: { address: ctx.ownerAddress } }
        : { status: "not_connected", reason: "Connect your QIE Wallet and sign in." };
    },
  };

  const qusdc: IntegrationAdapter = {
    descriptor: INTEGRATION_BY_ID.qusdc,
    operations: [qusdcTransferOperation],
    async status(ctx) {
      const profile = deps.profile();
      if (!profile.isReady || profile.gate === null) {
        return { status: "needs_action", reason: "network not ready", detail: { allowanceAtomic: "0" } };
      }
      const reader = deps.chain();
      if (reader === null) {
        return {
          status: "needs_action",
          reason: "Chain access is not configured on this server yet.",
          detail: { allowanceAtomic: "0" },
        };
      }
      try {
        const allowance = await reader.readAllowance({
          owner: ctx.ownerAddress,
          token: profile.tokens.QUSDC,
          spender: profile.gate,
        });
        if (allowance > 0n) {
          return { status: "connected", detail: { allowanceAtomic: allowance.toString() } };
        }
        return {
          status: "needs_action",
          reason: "Approve a QUSDC allowance for the Gate.",
          detail: { allowanceAtomic: "0" },
        };
      } catch {
        return { status: "needs_action", reason: "The QUSDC allowance could not be read right now. Try again in a moment." };
      }
    },
  };

  const qiedex: IntegrationAdapter = {
    descriptor: INTEGRATION_BY_ID.qiedex,
    operations: [qiedexQuoteOperation, qiedexSwapOperation],
    status: async (ctx) => toggleStatus(ctx),
  };

  const qieId: IntegrationAdapter = {
    descriptor: INTEGRATION_BY_ID.qie_id,
    operations: [qieIdOperation],
    status: async (ctx) => toggleStatus(ctx),
  };

  const httpX402: IntegrationAdapter = {
    descriptor: INTEGRATION_BY_ID.http_x402,
    operations: [apiRequestOperation, x402PaymentOperation, x402CallOperation],
    status: async (ctx) => toggleStatus(ctx),
  };

  return [qieWallet, qusdc, qiedex, qieId, httpX402];
}
