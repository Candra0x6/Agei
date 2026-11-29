import { createChainReader } from "./reader";
import { createChainWriter } from "./writer";
import type { ChainBindings } from "../ports/chain";

export function createDefaultChain(): ChainBindings {
  return { reader: createChainReader(), writer: createChainWriter() };
}
