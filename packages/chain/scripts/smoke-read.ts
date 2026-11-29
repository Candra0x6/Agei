import {
  concat,
  encodeAbiParameters,
  keccak256,
  parseAbiParameters,
  toHex,
  zeroAddress,
  type Address,
  type Hex,
} from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { amountOutFor } from "@agei/shared";
import {
  buildIntent,
  buildIntentTypedData,
  createQiePublicClient,
  decodeGateError,
  GATE_ABI,
  getProfile,
  hashIntent,
  INTENT_TYPES,
  isAssetOutAllowed,
  isRecipientAllowed,
  parseQusdc,
  quoteSwap,
  randomBytes32,
  readBalances,
  readDomainSeparator,
  readGrant,
  readGrantEvents,
  rebuildAllowlists,
  resolveQieId,
  ROUTER_ABI,
  signIntentWithAccount,
  simulateExecute,
  TOKENS,
  formatQusdc,
  formatWqie,
  type GrantEvent,
} from "../src";

const OWNER: Address = "0x8c30394213Db5383a0E5139FE8D56ae8125DA552";

let failures = 0;

function check(name: string, ok: boolean, detail: string): void {
  if (!ok) {
    failures += 1;
  }
  process.stdout.write(`${ok ? "PASS" : "FAIL"}  ${name}: ${detail}\n`);
}

function structHashOf(intent: ReturnType<typeof buildIntent>): Hex {
  const typeHash = keccak256(
    toHex(
      "Intent(address owner,address agent,uint8 kind,address token,address recipient,address assetOut,uint256 amount,uint256 minOut,bytes32 resourceId,bytes32 nonce,uint48 validAfter,uint48 validBefore)",
    ),
  );
  const encoded = encodeAbiParameters(
    parseAbiParameters(
      "bytes32, address, address, uint8, address, address, address, uint256, uint256, bytes32, bytes32, uint48, uint48",
    ),
    [
      typeHash,
      intent.owner,
      intent.agent,
      intent.kind,
      intent.token,
      intent.recipient,
      intent.assetOut,
      intent.amount,
      intent.minOut,
      intent.resourceId,
      intent.nonce,
      intent.validAfter,
      intent.validBefore,
    ],
  );
  return keccak256(encoded);
}

async function main(): Promise<void> {
  const profile = getProfile();
  check("profile ready", profile.isReady, `${profile.name} chain ${profile.chainId}, missing [${profile.missing.join(", ")}]`);
  if (!profile.isReady || profile.gate === null) {
    process.exit(1);
  }
  const gate = profile.gate;
  const client = createQiePublicClient(profile);

  const chainId = await client.getChainId();
  check("rpc chain id", chainId === profile.chainId, `rpc answered ${chainId}`);
  const block = await client.getBlockNumber();
  process.stdout.write(`INFO  latest block ${block}\n`);

  const balances = await readBalances(client, OWNER);
  check(
    "readBalances(owner)",
    balances.QUSDC >= 0n,
    `QIE ${balances.QIE} wei, QUSDC ${formatQusdc(balances.QUSDC)}, WQIE ${formatWqie(balances.WQIE)}`,
  );

  const amountIn = parseQusdc("0.05");
  const quote = await quoteSwap(client, { tokenIn: TOKENS.QUSDC.address, tokenOut: TOKENS.WQIE.address, amountIn });
  const routerAmounts = await client.readContract({
    address: profile.dex.router,
    abi: ROUTER_ABI,
    functionName: "getAmountsOut",
    args: [amountIn, [TOKENS.QUSDC.address, TOKENS.WQIE.address]],
  });
  const routerOut = routerAmounts[routerAmounts.length - 1];
  check(
    "quoteSwap(0.05 QUSDC) equals router getAmountsOut",
    routerOut === quote.amountOut,
    `quote ${quote.amountOut} WQIE wei (${formatWqie(quote.amountOut)}), router ${routerOut}`,
  );
  const localOut = amountOutFor(amountIn, quote.reserveIn, quote.reserveOut);
  check("quoteSwap equals local constant-product math", localOut === quote.amountOut, `local ${localOut}`);
  check(
    "quote fields",
    quote.minOut < quote.amountOut && quote.feeBps === 30 && !quote.thinLiquidity,
    `minOut ${quote.minOut} impact ${quote.priceImpactBps} bps thin ${quote.thinLiquidity} reserves ${quote.reserveIn}/${quote.reserveOut}`,
  );
  const big = await quoteSwap(client, {
    tokenIn: TOKENS.QUSDC.address,
    tokenOut: TOKENS.WQIE.address,
    amountIn: parseQusdc("100"),
  });
  check("thinLiquidity above 100 bps", big.thinLiquidity, `100 QUSDC impact ${big.priceImpactBps} bps`);

  const ephemeral = privateKeyToAccount(generatePrivateKey());
  const intent = buildIntent({
    owner: ephemeral.address,
    agent: ephemeral.address,
    kind: "transfer",
    recipient: OWNER,
    amount: 1n,
    resourceId: randomBytes32(),
    validForSeconds: 600,
  });
  const domainSeparator = await readDomainSeparator(client);
  const localDigest = keccak256(concat(["0x1901", domainSeparator, structHashOf(intent)]));
  const libraryDigest = hashIntent(intent, gate);
  check(
    "hashIntent equals digest from the Gate's DOMAIN_SEPARATOR",
    libraryDigest === localDigest,
    `digest ${libraryDigest}, DOMAIN_SEPARATOR ${domainSeparator}`,
  );
  const typed = buildIntentTypedData(intent, gate);
  check(
    "typed data domain",
    JSON.stringify(typed.types) === JSON.stringify(INTENT_TYPES) && typed.primaryType === "Intent",
    `chainId ${profile.chainId}, verifyingContract ${gate}`,
  );

  const signature = await signIntentWithAccount(ephemeral, intent, gate);
  const accepted = await simulateExecute(client, intent, signature);
  check(
    "Gate accepts the signature (eth_call passes signature, nonce, window, then stops at the token pull)",
    !accepted.ok && (accepted.code === "no_allowance" || accepted.code === "insufficient_balance"),
    JSON.stringify(accepted, (_key, value: unknown) => (typeof value === "bigint" ? value.toString() : value)),
  );

  const stranger = privateKeyToAccount(generatePrivateKey());
  const forged = await signIntentWithAccount(stranger, intent, gate);
  const rejected = await simulateExecute(client, intent, forged);
  check("Gate rejects a foreign signature", !rejected.ok && rejected.code === "invalid_signature", JSON.stringify(rejected));

  const zeroGrant = await readGrant(client, { owner: OWNER, agent: zeroAddress });
  const rawGrant = await client.readContract({
    address: gate,
    abi: GATE_ABI,
    functionName: "grantOf",
    args: [OWNER, zeroAddress, TOKENS.QUSDC.address],
  });
  check(
    "grantOf(zero agent) is inactive",
    zeroGrant.grant === null && !rawGrant.active && zeroGrant.spent === 0n && zeroGrant.remainingInWindow === 0n,
    `active ${rawGrant.active}, remaining ${zeroGrant.remainingInWindow}, windowEndsAt ${zeroGrant.windowEndsAt}`,
  );

  const allowed = await isRecipientAllowed(client, { owner: OWNER, agent: zeroAddress, recipient: OWNER });
  const assetAllowed = await isAssetOutAllowed(client, { owner: OWNER, agent: zeroAddress, asset: TOKENS.WQIE.address });
  check("allowlists empty for zero agent", !allowed && !assetAllowed, `recipient ${allowed}, assetOut ${assetAllowed}`);

  const events = await readGrantEvents(client, { owner: OWNER, agent: zeroAddress });
  check("readGrantEvents scans deploy block to head in chunks", events.length === 0, `${events.length} events`);

  const stamp = { blockNumber: 1n, transactionHash: "0x00" as Hex };
  const a: Address = "0x00000000000000000000000000000000000000a1";
  const b: Address = "0x00000000000000000000000000000000000000b2";
  const sample: GrantEvent[] = [
    { ...stamp, logIndex: 0, type: "RecipientSet", recipient: a, allowed: true },
    { ...stamp, logIndex: 1, type: "RecipientSet", recipient: b, allowed: true },
    { ...stamp, logIndex: 2, type: "RecipientSet", recipient: b, allowed: false },
    { ...stamp, logIndex: 3, type: "AssetOutSet", asset: a, allowed: true },
    { ...stamp, blockNumber: 2n, logIndex: 0, type: "AllRevoked" },
    { ...stamp, blockNumber: 3n, logIndex: 0, type: "RecipientSet", recipient: b, allowed: true },
  ];
  const rebuilt = rebuildAllowlists(sample);
  check(
    "rebuildAllowlists honours the revokeAll epoch",
    rebuilt.recipients.length === 1 && rebuilt.recipients[0] === b && rebuilt.assetsOut.length === 0,
    JSON.stringify(rebuilt),
  );

  const qieId = await resolveQieId(client, "alice.qie");
  check(
    "resolveQieId on testnet is a typed not-available result",
    profile.name !== "testnet" || qieId.status === "not_available",
    JSON.stringify(qieId),
  );

  check(
    "decodeGateError maps a Gate selector",
    decodeGateError("0x8baa579f") === "invalid_signature",
    `0x8baa579f -> ${decodeGateError("0x8baa579f")}`,
  );

  process.stdout.write(failures === 0 ? "RESULT  all checks passed\n" : `RESULT  ${failures} check(s) failed\n`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error: unknown) => {
  process.stderr.write(`smoke failed: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
});
