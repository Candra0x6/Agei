import { formatQie, formatQusdc, formatWqie, isAddress } from "@agei/shared";
import { defineOperation } from "../engine/operation";
import { entry, officialToken } from "./helpers";

export const qieWalletOperation = defineOperation({
  nodeType: "qie_wallet",
  kind: "read",
  template: null,
  validate(config) {
    return isAddress(config.address)
      ? []
      : [{ path: "address", message: `"${config.address}" is not a valid wallet address` }];
  },
  summarize(config) {
    return `Read ${config.tokens.join(", ")} balances of ${config.address}`;
  },
  async run(ctx, config) {
    const address = config.address.toLowerCase() as `0x${string}`;
    const tokens = [...new Set(config.tokens)];
    const results = await Promise.all(
      tokens.map(async (token) => {
        switch (token) {
          case "QIE": {
            const raw = await ctx.ports.rpc.getBalance(address);
            return [token, entry(raw, formatQie(raw))] as const;
          }
          case "QUSDC": {
            const raw = await ctx.ports.rpc.erc20Balance(officialToken("QUSDC"), address);
            return [token, entry(raw, formatQusdc(raw))] as const;
          }
          case "WQIE": {
            const raw = await ctx.ports.rpc.erc20Balance(officialToken("WQIE"), address);
            return [token, entry(raw, formatWqie(raw))] as const;
          }
        }
      }),
    );
    return { ok: true, output: { address, balances: Object.fromEntries(results) } };
  },
});
