import type { Address, Hex } from "../primitives";

export type DeploymentRecord = {
  chainId: number;
  gate: Address;
  router: Address;
  factory: Address;
  pair: Address;
  qusdc: Address;
  wqie: Address;
  deployTxHash: Hex;
  deployBlock: number;
  deployedAt: string;
};

export type Deployments = { testnet: DeploymentRecord | null; mainnet: DeploymentRecord | null };

export const DEPLOYMENTS: Deployments = {
  testnet: {
    chainId: 1983,
    gate: "0x9138A9aCc463E9D33490D983472749a223c04A3f",
    router: "0x45C75193681048643b7697F5104d0e85A2738eF6",
    factory: "0xA77fCB6adD9094279fAF114c052741F3adCD6EC1",
    pair: "0xa98aa27F5f4Be2f6d97143379DD5101bF36F26eb",
    qusdc: "0x8f63Fcbbc31668d07FC0Bff0bDE911C3EaFf921C",
    wqie: "0x2eFAc1d531C0e9650A04aEB45F30df931941C182",
    deployTxHash: "0x3d740c078c39268a5c65833a428ff69968d7e1dc22085c2111a5a98387392c83",
    deployBlock: 9863775,
    deployedAt: "2026-11-20T07:31:36.764Z",
  },
  mainnet: {
    chainId: 1990,
    gate: "0x851b8465CA3De864eF9978d9a61C9FB4C2b31B49",
    router: "0x08cd2e72e156D8563B4351eb4065C262A9f553Ef",
    factory: "0x8E23128a5511223bE6c0d64106e2D4508C08398C",
    pair: "0x73a3cCF7da7e473ed2e9994aE764f0E30f4e4DFe",
    qusdc: "0x3F43DA82eC9A4f5285F10FaF1F26EcA7319E5DA5",
    wqie: "0x0087904D95BEe9E5F24dc8852804b547981A9139",
    deployTxHash: "0x81b4dde786f0eae057b7dd08a06acebbd2469ec14f5d4caa2af7bca9cdee60bf",
    deployBlock: 12254541,
    deployedAt: "2026-11-29T09:17:30.000Z",
  },
};
