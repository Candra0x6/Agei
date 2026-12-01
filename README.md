<div align="center">

<img src="apps/web/public/brand/logo.webp" alt="Agei" height="120" />

# Agei

**Connect your finance. Empower your AI.**

Let an AI agent spend your QUSDC on QIE, inside rules you set and the chain enforces. No keys handed over.

[![QIE mainnet](https://img.shields.io/badge/QIE%20mainnet-live%20(1990)-a3452e)](https://mainnet.qie.digital/address/0x851b8465CA3De864eF9978d9a61C9FB4C2b31B49)
[![Contract](https://img.shields.io/badge/AgeiGate-verified-b58d3c)](https://mainnet.qie.digital/address/0x851b8465CA3De864eF9978d9a61C9FB4C2b31B49)
[![x402](https://img.shields.io/badge/x402-v2-15110c)](#x402-pay-per-call)
[![MCP](https://img.shields.io/badge/MCP-ready-4a6786)](#how-an-agent-uses-it)

[**Live app**](https://qie-agei-mainnet.vercel.app) · [Contract](https://mainnet.qie.digital/address/0x851b8465CA3De864eF9978d9a61C9FB4C2b31B49) · [Mainnet activity](docs/MAINNET_ACTIVITY.md) · Built for QIE Hackathon 3.0

</div>

---

## The problem

AI agents are ready to act. Giving them a private key is not a safe answer, and giving them nothing makes them useless. Agei sits between: **you** keep the keys, the **agent** gets a narrow, revocable permission, and a smart contract checks every payment before it moves.

## How it works

```
 You (owner wallet)                 Agei Studio                    QIE mainnet
 ──────────────────                 ───────────                    ───────────
 1. sign in with your wallet  ───►  build actions visually
 2. approve QUSDC to the Gate ───────────────────────────────────►  AgeiGate
 3. setGrant(agent, limits)   ───────────────────────────────────►  per-tx cap, daily cap,
                                                                    recipient allowlist,
 AI agent (managed key)                                             slippage cap, expiry
 ──────────────────────
 4. calls an MCP tool or REST ──►  Agei signs an EIP-712 Intent ──►  Gate checks every rule
                                   relayer pays the gas             then moves the funds
```

- **Rules live on chain.** `AgeiGate` has no owner, no admin, no pause, no fee, is not upgradeable, and holds no funds. The agent can only do what your grant says.
- **Revoke in one transaction.** `revokeAll(agent)` kills every grant for that agent at once.
- **Owner-signed approvals.** Anything over a cap needs your signature, not the agent's.
- **Gas is handled.** A relayer pays gas for agent calls, so the agent wallet holds nothing.

## How an agent uses it

Every published action becomes a tool, over both transports:

| Transport | Endpoint | Auth |
|---|---|---|
| MCP | `/api/mcp/<owner>` | `Authorization: Bearer <agent key>` |
| REST | `/api/a/<owner>/<slug>` | same key |

Built-in tools: `pay_invoice`, `swap_to_qie`, `agei_get_permissions`, `agei_check_approval`.

### x402: pay per call

Publish an action as a paid endpoint. An unpaid call returns `402` with a `PAYMENT-REQUIRED` header; the caller signs an EIP-712 Intent and retries with `PAYMENT-SIGNATURE`. Settlement goes through the same Gate (`assetTransferMethod: "qie-gate"`). A `payment_required` result is the normal challenge, not an error.

## What is live

| | |
|---|---|
| Network | QIE mainnet, chain `1990` |
| AgeiGate | [`0x851b8465CA3De864eF9978d9a61C9FB4C2b31B49`](https://mainnet.qie.digital/address/0x851b8465CA3De864eF9978d9a61C9FB4C2b31B49), source verified |
| Token | QUSDC `0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5` (6 decimals) |
| DEX | QIEDEX router `0x08cd2e72e156D8563B4351eb4065C262A9f553Ef` |
| App | <https://qie-agei-mainnet.vercel.app> |

**Real activity:** 25 wallets ran the full journey on mainnet, 100 transactions, no reverts, spread over about 11 hours. Every transaction is linked in [docs/MAINNET_ACTIVITY.md](docs/MAINNET_ACTIVITY.md). These are wallets the builder created, so read them as proof the flow works, not as user traction.

## Repo map

```
apps/web         Next.js app: landing, Studio (build actions), Monitor (live calls)
packages/shared  types, network records, x402 headers, action graphs
packages/server  MCP + REST handlers, auth, agents, executions
packages/chain   viem clients, Gate calls, EIP-712 signing, swap quotes
contracts        Foundry: AgeiGate.sol + deployment record (see contracts/README.md)
scripts/e2e      mainnet smoke, x402 payer, 25-wallet runner
docs             mainnet activity and research notes
```

## Run it locally

```bash
pnpm install
cp .env.example .env.local     # fill in the values
pnpm dev                       # http://localhost:3000
pnpm typecheck && pnpm test
```

Needs Node 22 or later and pnpm. Select the network with `QIE_NETWORK=mainnet|testnet`. Contract build and deploy steps are in [contracts/README.md](contracts/README.md) and `contracts/RUNBOOK.md`.

## Honest limits

- The Gate has not had a third-party audit. Amounts in the demo are cents on purpose.
- The QIEDEX router source is not verified on the explorer; the Gate pins it, approves exactly the swap amount, resets the approval, checks `minOut` against the owner's measured balance change, and the caps bound any loss.
- x402 signing through the QIE Wallet extension is untested; the flow is tested with a private-key signer.

## Team

Built solo by **Kurniawan Candra Mahardika** ([@Candra0x6](https://github.com/Candra0x6)).
