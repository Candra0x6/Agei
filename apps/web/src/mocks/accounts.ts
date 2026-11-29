import { type Address, toAddress } from "@/lib/contracts";

export const ACCOUNT_A: Address = toAddress("0x7a3b9c1d5e2f4a6b8c0d1e3f5a7b9c2d4e6f8a1b");
export const ACCOUNT_B: Address = toAddress("0x2c4e6a8b0d1f3a5c7e9b1d3f5a7c9e1b3d5f7a9c");
export const TREASURY_DELEGATE: Address = toAddress("0x9d8c7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f2e1d0c");
export const SEEDED_DELEGATE: Address = TREASURY_DELEGATE;
export const INVOICE_RECIPIENT: Address = "0x91afc4b7e2d9a06f15e83b2c7d4a1f986e053c0d";

export const MOCK_ACCOUNTS = [
  { address: ACCOUNT_A, tag: "Owner A" },
  { address: ACCOUNT_B, tag: "Payer B" },
] as const;

export function accountTag(address: string | null | undefined): string | null {
  const found = MOCK_ACCOUNTS.find((account) => account.address === address?.toLowerCase());
  return found ? found.tag : null;
}
