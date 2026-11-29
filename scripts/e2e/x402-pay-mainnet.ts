// Pays one x402 call on QIE mainnet as the payer in PAYER_PRIVATE_KEY.
// Usage: PAYER_PRIVATE_KEY=0x.. tsx --env-file=.env.mainnet --tsconfig scripts/e2e/tsconfig.json scripts/e2e/x402-pay-mainnet.ts <url> '<json body>'
import { privateKeyToAccount } from "viem/accounts";
import type { Hex } from "viem";

process.env.QIE_NETWORK = "mainnet";

async function main(): Promise<void> {
  const chain = await import("@agei/chain");
  const shared = await import("@agei/shared");
  const [url, bodyText = "{}"] = process.argv.slice(2);
  const key = process.env.PAYER_PRIVATE_KEY;
  if (!url || !key) {
    throw new Error("usage: PAYER_PRIVATE_KEY=0x.. x402-pay-mainnet.ts <url> '<json body>'");
  }
  const payer = privateKeyToAccount(key as Hex);
  const publicClient = chain.createQiePublicClient();
  const walletClient = chain.createQieWalletClient(payer);
  const post = (headers: Record<string, string> = {}) =>
    fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: bodyText });

  const first = await post();
  console.log("1) unpaid call ->", first.status);
  if (first.status !== 402) {
    console.log(await first.text());
    throw new Error("expected 402");
  }
  const header = first.headers.get(shared.PAYMENT_HEADERS.required);
  if (header === null) {
    throw new Error("no PAYMENT-REQUIRED header");
  }
  const required = shared.decodeHeader(header, shared.paymentRequiredSchema);
  const accepted = required.accepts[0];
  if (accepted === undefined) {
    throw new Error("no accepted payment option");
  }
  const amount = BigInt(accepted.amount);
  console.log(`   price ${shared.formatQusdc(amount)} QUSDC to ${accepted.payTo}, network ${accepted.network}, payer ${payer.address}`);

  const gate = accepted.extra.gate;
  const allowance = await chain.readAllowance(publicClient, { owner: payer.address });
  if (allowance < amount) {
    const req = chain.buildApprove({ amount: shared.parseQusdc("0.05") });
    const hash = await walletClient.sendTransaction({ to: req.to, data: req.data });
    await chain.waitForReceipt(publicClient, hash, { timeoutMs: 300_000 });
    console.log("   approved Gate for 0.05 QUSDC", shared.explorerTxUrl(hash));
  }

  const intent = shared.buildIntent({
    owner: payer.address,
    agent: payer.address,
    kind: "transfer",
    recipient: accepted.payTo,
    amount,
    resourceId: accepted.extra.resourceId,
    validForSeconds: 120,
  });
  const signature = await chain.signIntentWithAccount(payer, intent, gate);
  const payment = {
    x402Version: 2,
    resource: required.resource,
    accepted,
    payload: { intent: shared.intentToJson(intent), signature },
  };
  const second = await post({ [shared.PAYMENT_HEADERS.signature]: shared.encodeHeader(payment) });
  console.log("2) paid call ->", second.status);
  console.log("   body:", (await second.text()).slice(0, 600));
  const receipt = second.headers.get(shared.PAYMENT_HEADERS.response);
  if (receipt !== null) {
    const settled = shared.decodeHeader(receipt, shared.settlementResponseSchema);
    console.log("   settlement:", JSON.stringify(settled));
    if (settled.transaction) {
      console.log("   tx", shared.explorerTxUrl(settled.transaction as Hex));
    }
  }
  process.exitCode = second.status === 200 ? 0 : 1;
}

main().then(
  () => process.exit(process.exitCode ?? 0),
  (error: unknown) => {
    console.log("FATAL", error instanceof Error ? error.message : String(error));
    process.exit(2);
  },
);
