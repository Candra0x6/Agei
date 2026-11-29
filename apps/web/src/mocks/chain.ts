import type { ChainPort, SetGrantArgs } from "@/lib/ports/types";
import {
  type Address,
  CHAIN,
  getProfile,
  formatBps,
  formatQusdc,
  type Hex,
  MOCK_GATE,
  PortError,
  shortAddress,
  type SimResult,
  templatesToBits,
  TOKENS,
  type TxRequest,
  type TxSummary,
} from "@/lib/contracts";
import {
  decodeCall,
  encodeApprove,
  encodeRevokeAll,
  encodeRevokeGrant,
  encodeSetAssetOut,
  encodeSetGrant,
  encodeSetRecipient,
  encodeTransfer,
} from "./calldata";
import { clock } from "./clock";
import { delay, sleep } from "./delay";
import { balancesFor } from "./fixtures";
import { formatDuration, formatExpiry } from "./format";
import {
  applyCall,
  gateAllowance,
  getBalance,
  pushTx,
  readGrantState,
  simulateExecute,
} from "./gate-core";
import { getScenario, getWorld, transact } from "./store";
import type { TxKind, TxRecord } from "./state";

export function assertRpcUp(): void {
  if (getScenario().rpc === "down") {
    throw new PortError("rpc_unavailable", "The QIE RPC did not answer.");
  }
}

async function readGuard(): Promise<void> {
  await delay();
  assertRpcUp();
  finalizeDueTxs();
}

export function finalizeDueTxs(): void {
  const nowMs = clock.now();
  const due = getWorld().txs.some((tx) => tx.status === "pending" && tx.confirmAt <= nowMs);
  if (!due) {
    return;
  }
  transact((world) => {
    const pending = world.txs
      .filter((tx) => tx.status === "pending" && tx.confirmAt <= nowMs)
      .sort((left, right) => left.confirmAt - right.confirmAt);
    for (const tx of pending) {
      if (tx.willRevert) {
        tx.status = "reverted";
        tx.revertReason = "The transaction was reverted (forced by the MOCK panel).";
      } else {
        const call = decodeCall(tx.to, tx.data);
        const result = call
          ? applyCall(world, tx.from, call, nowMs)
          : ({ ok: false, code: "internal_error", message: "Unknown call." } as const);
        if (result.ok) {
          tx.status = "success";
        } else {
          tx.status = "reverted";
          tx.revertReason = result.message;
        }
      }
      world.blockNumber += 1;
      tx.blockNumber = world.blockNumber;
    }
  });
}

export function confirmDelayMs(): number {
  const scenario = getScenario();
  if (scenario.walletTransactions === "slow") {
    return 20_000;
  }
  return scenario.apiLatency === "instant" ? 0 : 1500;
}

export function submitTransaction(args: { from: Address; to: Address; data: Hex; summary: TxSummary }): Hex {
  const scenario = getScenario();
  const call = decodeCall(args.to, args.data);
  const kind: TxKind = call ? call.kind : "unknown";
  return transact((world) => {
    const record: TxRecord = pushTx(world, {
      kind,
      from: args.from,
      to: args.to,
      data: args.data,
      status: "pending",
      summary: args.summary.title,
      confirmAt: clock.now() + confirmDelayMs(),
      willRevert: scenario.walletTransactions === "revert",
      label: null,
    });
    return record.hash;
  });
}

const GATE_LABEL = "Agei Gate (mock)";

function amountLine(label: string, atomic: bigint) {
  return { label, value: `${formatQusdc(atomic)} QUSDC` };
}

const NETWORK_LINE = { label: "Network", value: `QIE ${CHAIN.id}` };

export function buildApprove(args: { amount: bigint }): TxRequest {
  return {
    to: TOKENS.QUSDC.address,
    data: encodeApprove(MOCK_GATE.address, args.amount),
    summary: {
      title: args.amount === 0n ? "Remove QUSDC spending approval" : "Approve QUSDC spending",
      lines: [
        { label: "Token", value: "QUSDC" },
        { label: "Spender", value: `${GATE_LABEL} ${shortAddress(MOCK_GATE.address)}` },
        amountLine("Amount", args.amount),
        NETWORK_LINE,
      ],
    },
  };
}

export function buildSetGrant(args: SetGrantArgs): TxRequest {
  const { grant } = args;
  return {
    to: MOCK_GATE.address,
    data: encodeSetGrant(
      args.agent,
      grant.token,
      {
        active: true,
        expiresAt: grant.expiresAt,
        perTxLimit: BigInt(grant.perTxLimit),
        periodLimit: BigInt(grant.periodLimit),
        periodSeconds: grant.periodSeconds,
        templates: templatesToBits(grant.templates),
        recipientAllowlistOn: grant.recipientAllowlistOn,
        maxSlippageBps: grant.maxSlippageBps,
      },
      grant.recipients,
      grant.assetsOut,
    ),
    summary: {
      title: "Set agent permissions",
      lines: [
        ...(args.label ? [{ label: "Agent label", value: args.label }] : []),
        { label: "Agent", value: shortAddress(args.agent) },
        { label: "Can", value: grant.templates.map((template) => (template === "transfer" ? "Transfer" : "Swap")).join(" and ") },
        amountLine("Per call", BigInt(grant.perTxLimit)),
        amountLine("Per period", BigInt(grant.periodLimit)),
        { label: "Period", value: formatDuration(grant.periodSeconds) },
        { label: "Expires", value: formatExpiry(grant.expiresAt) },
        { label: "Recipients", value: grant.recipientAllowlistOn ? `${grant.recipients.length} allowed` : "any" },
        ...(grant.templates.includes("swap")
          ? [
              { label: "Output assets", value: `${grant.assetsOut.length} allowed` },
              { label: "Slippage", value: formatBps(grant.maxSlippageBps) },
            ]
          : []),
        NETWORK_LINE,
      ],
    },
  };
}

export function buildRevokeGrant(args: { agent: Address }): TxRequest {
  return {
    to: MOCK_GATE.address,
    data: encodeRevokeGrant(args.agent, TOKENS.QUSDC.address),
    summary: {
      title: "Revoke agent permission",
      lines: [{ label: "Agent", value: shortAddress(args.agent) }, { label: "Token", value: "QUSDC" }, NETWORK_LINE],
    },
  };
}

export function buildRevokeAll(args: { agent: Address }): TxRequest {
  return {
    to: MOCK_GATE.address,
    data: encodeRevokeAll(args.agent),
    summary: {
      title: "Revoke all permissions for an agent",
      lines: [{ label: "Agent", value: shortAddress(args.agent) }, { label: "Tokens", value: "all" }, NETWORK_LINE],
    },
  };
}

export function buildSetRecipient(args: { agent: Address; recipient: Address; allowed: boolean }): TxRequest {
  return {
    to: MOCK_GATE.address,
    data: encodeSetRecipient(args.agent, args.recipient, args.allowed),
    summary: {
      title: args.allowed ? "Allow a recipient for an agent" : "Remove a recipient from an agent",
      lines: [
        { label: "Agent", value: shortAddress(args.agent) },
        { label: "Recipient", value: shortAddress(args.recipient) },
        NETWORK_LINE,
      ],
    },
  };
}

export function buildSetAssetOut(args: { agent: Address; asset: Address; allowed: boolean }): TxRequest {
  return {
    to: MOCK_GATE.address,
    data: encodeSetAssetOut(args.agent, args.asset, args.allowed),
    summary: {
      title: args.allowed ? "Allow an output asset for an agent" : "Remove an output asset from an agent",
      lines: [
        { label: "Agent", value: shortAddress(args.agent) },
        { label: "Asset", value: args.asset === TOKENS.WQIE.address ? "WQIE" : shortAddress(args.asset) },
        NETWORK_LINE,
      ],
    },
  };
}

export function buildTransfer(args: { token: Address; to: Address; amount: bigint }): TxRequest {
  return {
    to: args.token,
    data: encodeTransfer(args.to, args.amount),
    summary: {
      title: "Send tokens",
      lines: [
        { label: "Token", value: args.token === TOKENS.QUSDC.address ? "QUSDC" : "WQIE" },
        { label: "To", value: shortAddress(args.to) },
        amountLine("Amount", args.amount),
        NETWORK_LINE,
      ],
    },
  };
}

export async function simulateRequest(request: TxRequest, from: Address): Promise<SimResult> {
  await readGuard();
  const call = decodeCall(request.to, request.data);
  if (!call) {
    return { ok: false, code: "unknown", message: "The Gate does not recognise this call." };
  }
  const world = structuredClone(getWorld());
  if (call.kind === "approve" && call.amount > 0n && getBalance(world, from, "QUSDC") === 0n) {
    return {
      ok: false,
      code: "insufficient_balance",
      message: "This wallet holds no QUSDC, so there is nothing to authorize.",
    };
  }
  if (call.kind === "execute") {
    const result = simulateExecute(world, call.intent, call.signature, clock.nowSeconds());
    return result.ok ? { ok: true } : { ok: false, code: result.code, message: result.message };
  }
  const result = applyCall(world, from, call, clock.now());
  return result.ok ? { ok: true } : { ok: false, code: result.code, message: result.message };
}

export function createMockChain(): ChainPort {
  return {
    deployment: {
      chainId: CHAIN.id,
      address: getProfile().gate ?? MOCK_GATE.address,
      isDeployed: getProfile().gate !== null,
      mock: true,
    },
    async getBlockNumber() {
      await readGuard();
      return BigInt(getWorld().blockNumber);
    },
    async readAllowance(args) {
      await readGuard();
      return gateAllowance(getWorld(), args.owner);
    },
    async readGrant(args) {
      await readGuard();
      return readGrantState(
        getWorld(),
        { owner: args.owner, agent: args.agent, token: args.token ?? TOKENS.QUSDC.address },
        clock.nowSeconds(),
      );
    },
    async readBalances(address) {
      await readGuard();
      const balances = balancesFor(getWorld(), address);
      return { QIE: balances.QIE, QUSDC: balances.QUSDC, WQIE: balances.WQIE };
    },
    buildApprove,
    buildSetGrant,
    buildRevokeGrant,
    buildRevokeAll,
    buildSetRecipient,
    buildSetAssetOut,
    buildTransfer,
    simulate: simulateRequest,
    async waitForReceipt(hash) {
      for (let attempt = 0; attempt < 240; attempt += 1) {
        await sleep(attempt === 0 ? 0 : 500);
        assertRpcUp();
        finalizeDueTxs();
        const tx = getWorld().txs.find((candidate) => candidate.hash === hash);
        if (!tx) {
          throw new PortError("not_found", "That transaction is not known to the chain.");
        }
        if (tx.status !== "pending") {
          return { status: tx.status === "success" ? "success" : "reverted", blockNumber: BigInt(tx.blockNumber) };
        }
      }
      throw new PortError("rpc_unavailable", "The transaction did not confirm in time.");
    },
  };
}
