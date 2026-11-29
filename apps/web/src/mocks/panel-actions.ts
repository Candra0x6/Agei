import { type Address, MOCK_GATE, TOKENS, WRONG_CHAIN_ID, CHAIN, tryParseQusdc } from "@/lib/contracts";
import { clock } from "./clock";
import { setAllowance, setBalance } from "./gate-core";
import { clearedFailures, type MockScenario } from "./scenario";
import { ACCOUNT_B } from "./accounts";
import { resetMock, update } from "./store";
import type { PresetName } from "./state";

export function patchScenario(patch: Partial<MockScenario>): void {
  update((world) => {
    world.scenario = { ...world.scenario, ...patch };
    world.epoch += 1;
  });
}

export function clearForcedFailures(): void {
  update((world) => {
    world.scenario = clearedFailures(world.scenario);
    world.epoch += 1;
  });
}

export function resetPreset(preset: PresetName): void {
  resetMock(preset);
}

export function switchAccount(address: Address): void {
  update((world) => {
    world.wallet.activeAccount = address;
    world.epoch += 1;
  });
}

export function setWalletNetwork(network: "qie" | "wrong"): void {
  update((world) => {
    world.wallet.chainId = network === "qie" ? CHAIN.id : WRONG_CHAIN_ID;
    world.epoch += 1;
  });
}

export function advanceClock(milliseconds: number): void {
  update((world) => {
    world.scenario = { ...world.scenario, clockOffsetMs: world.scenario.clockOffsetMs + milliseconds };
    world.epoch += 1;
  });
}

export function resetClock(): void {
  patchScenario({ clockOffsetMs: 0 });
}

export function setAccountBalance(account: Address, decimal: string): boolean {
  const parsed = tryParseQusdc(decimal);
  if (parsed === null) {
    return false;
  }
  update((world) => {
    setBalance(world, account, "QUSDC", parsed);
    world.epoch += 1;
  });
  return true;
}

export function setAccountAllowance(account: Address, decimal: string): boolean {
  const parsed = tryParseQusdc(decimal);
  if (parsed === null) {
    return false;
  }
  update((world) => {
    setAllowance(world, account, TOKENS.QUSDC.address, MOCK_GATE.address, parsed);
    world.epoch += 1;
  });
  return true;
}

export function setPayerBalance(decimal: string): boolean {
  return setAccountBalance(ACCOUNT_B, decimal);
}

export function setPayerAllowance(decimal: string): boolean {
  return setAccountAllowance(ACCOUNT_B, decimal);
}

export function expireSessionNow(): void {
  update((world) => {
    const address = world.session.address;
    const entry = address ? world.sessions[address] : undefined;
    if (entry) {
      entry.expiresAt = new Date(clock.now() - 1000).toISOString();
    }
    world.epoch += 1;
  });
}

export function revokeAgentNow(agentId: string): void {
  update((world) => {
    const agent = world.agents.find((candidate) => candidate.id === agentId);
    if (agent) {
      agent.chainStatus = "revoked";
      if (agent.keyHash !== null && agent.keyRevokedAt === null) {
        agent.keyRevokedAt = clock.nowIso();
      }
      for (const record of world.grants) {
        if (record.owner === agent.ownerAddress && record.agent === agent.delegateAddress) {
          record.grant = { ...record.grant, active: false };
        }
      }
    }
    world.epoch += 1;
  });
}

export function expireAgentNow(agentId: string): void {
  update((world) => {
    const agent = world.agents.find((candidate) => candidate.id === agentId);
    if (agent) {
      const expired = clock.nowSeconds() - 1;
      agent.grant = { ...agent.grant, expiresAt: expired };
      for (const record of world.grants) {
        if (record.owner === agent.ownerAddress && record.agent === agent.delegateAddress) {
          record.grant = { ...record.grant, active: true, expiresAt: expired };
        }
      }
    }
    world.epoch += 1;
  });
}

export function setAgentLimits(agentId: string, perTx: string, period: string): boolean {
  const perTxLimit = tryParseQusdc(perTx);
  const periodLimit = tryParseQusdc(period);
  if (perTxLimit === null || periodLimit === null) {
    return false;
  }
  update((world) => {
    const agent = world.agents.find((candidate) => candidate.id === agentId);
    if (agent) {
      agent.grant = { ...agent.grant, perTxLimit: perTxLimit.toString(), periodLimit: periodLimit.toString() };
      for (const record of world.grants) {
        if (record.owner === agent.ownerAddress && record.agent === agent.delegateAddress) {
          record.grant = { ...record.grant, perTxLimit: perTxLimit.toString(), periodLimit: periodLimit.toString() };
        }
      }
    }
    world.epoch += 1;
  });
  return true;
}

export function setAgentKeyState(agentId: string, state: "active" | "expired" | "revoked"): void {
  update((world) => {
    const record = world.agents.find((candidate) => candidate.id === agentId);
    if (record && record.keyHash !== null) {
      record.keyRevokedAt = state === "revoked" ? clock.nowIso() : null;
      record.keyExpiresAt = state === "expired" ? new Date(clock.now() - 1000).toISOString() : null;
    }
    world.epoch += 1;
  });
}

export function expireApprovalNow(approvalId: string): void {
  update((world) => {
    const approval = world.approvals.find((candidate) => candidate.id === approvalId);
    if (approval && approval.status === "pending") {
      approval.expiresAt = new Date(clock.now() - 1000).toISOString();
    }
    world.epoch += 1;
  });
}
