import { isPortError, PortError } from "@agei/shared";

export async function onChain<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (isPortError(error)) {
      throw error;
    }
    const name = error instanceof Error ? error.name : "unknown";
    console.error(`[agei] chain call failed: ${name}`);
    throw new PortError("rpc_unavailable", "The QIE network did not answer. Try again in a moment.");
  }
}
