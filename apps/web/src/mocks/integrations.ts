import {
  type Address,
  CHAIN,
  INTEGRATIONS,
  INTEGRATION_BY_ID,
  type IntegrationId,
  type IntegrationView,
  missingRequirements,
  requirementHint,
} from "@/lib/contracts";
import { gateAllowance } from "./gate-core";
import type { MockWorld } from "./state";

type RawStatus = Pick<IntegrationView, "status" | "reason" | "connectedAt" | "detail">;

function walletStatus(world: MockWorld, owner: Address, headless: boolean): RawStatus {
  const row = world.integrations[owner]?.qie_wallet;
  if (headless) {
    return row ? { status: "connected", connectedAt: row.connectedAt, detail: { address: owner } } : { status: "not_connected" };
  }
  const signedIn = world.session.address === owner;
  if (signedIn && world.wallet.connected && world.wallet.chainId === CHAIN.id) {
    return { status: "connected", connectedAt: row?.connectedAt, detail: { address: owner } };
  }
  if (signedIn && world.wallet.connected) {
    return { status: "needs_action", reason: `Switch your wallet to ${CHAIN.name} (chain ${CHAIN.id}).` };
  }
  return { status: "not_connected", reason: "Connect your QIE Wallet and sign in." };
}

function baseStatus(world: MockWorld, owner: Address, id: IntegrationId, headless: boolean): RawStatus {
  if (id === "qie_wallet") {
    return walletStatus(world, owner, headless);
  }
  if (id === "qusdc") {
    const allowance = gateAllowance(world, owner);
    const row = world.integrations[owner]?.qusdc;
    if (allowance > 0n) {
      return { status: "connected", connectedAt: row?.connectedAt, detail: { allowanceAtomic: allowance.toString() } };
    }
    return {
      status: "needs_action",
      reason: "Approve a QUSDC allowance for the Gate.",
      detail: { allowanceAtomic: "0" },
    };
  }
  const row = world.integrations[owner]?.[id];
  if (row) {
    return { status: "connected", connectedAt: row.connectedAt };
  }
  return { status: "not_connected" };
}

export function integrationViews(world: MockWorld, owner: Address, headless = false): IntegrationView[] {
  const connected: IntegrationId[] = [];
  return INTEGRATIONS.map((descriptor): IntegrationView => {
    const raw = baseStatus(world, owner, descriptor.id, headless);
    const first = missingRequirements(descriptor.id, connected)[0];
    if (raw.status === "connected" && first !== undefined) {
      return { ...descriptor, status: "needs_action", reason: `${requirementHint(first)}.`, connectedAt: raw.connectedAt };
    }
    if (raw.status === "connected") {
      connected.push(descriptor.id);
    }
    return { ...descriptor, ...raw };
  });
}

export function connectedIntegrations(world: MockWorld, owner: Address, headless = false): IntegrationId[] {
  return integrationViews(world, owner, headless)
    .filter((view) => view.status === "connected")
    .map((view) => view.id);
}

export function integrationView(world: MockWorld, owner: Address, id: IntegrationId): IntegrationView {
  const found = integrationViews(world, owner).find((view) => view.id === id);
  return found ?? { ...INTEGRATION_BY_ID[id], status: "not_connected" };
}
