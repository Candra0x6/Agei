import type { AnyOperation } from "../engine/operation";
import { x402PaymentOperation } from "./http-x402";
import { apiRequestOperation, qieIdOperation, x402CallOperation } from "./not-enabled";
import { qieWalletOperation } from "./qie-wallet";
import { qiedexQuoteOperation, qiedexSwapOperation } from "./qiedex";
import { qusdcTransferOperation } from "./qusdc";

export * from "./adapter";
export * from "./integrations";
export * from "./registry";
export { requirementsFor } from "./http-x402";
export { notEnabledMessage } from "./not-enabled";

export const OPERATIONS: readonly AnyOperation[] = [
  qieWalletOperation,
  qusdcTransferOperation,
  qiedexQuoteOperation,
  qiedexSwapOperation,
  qieIdOperation,
  apiRequestOperation,
  x402PaymentOperation,
  x402CallOperation,
];
