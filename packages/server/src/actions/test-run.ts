import { actionGraphSchema, type Address, PortError, type TraceEvent } from "@agei/shared";
import { z } from "zod";
import { isAbortError, execute } from "../engine/execute";
import { connectedIntegrationIds } from "../integrations/service";
import { getPorts } from "../ports/compose";
import { loadOwnedAction } from "./service";

export const testRunBody = z.object({
  input: z.unknown().optional(),
  mode: z.literal("dry_run"),
  asAgentId: z.string().optional(),
});

export type TestRunRequest = z.infer<typeof testRunBody>;

function line(event: TraceEvent): string {
  return `${JSON.stringify(event, (_key, value: unknown) => (typeof value === "bigint" ? value.toString() : value))}\n`;
}

export async function startTestRun(
  ownerAddress: Address,
  actionId: string,
  request: TestRunRequest,
  signal?: AbortSignal,
): Promise<ReadableStream<Uint8Array>> {
  if (request.asAgentId !== undefined) {
    throw new PortError("validation_failed", "Dry runs as an agent are not enabled on this deployment yet.", {
      details: { field: "asAgentId" },
    });
  }
  const row = await loadOwnedAction(ownerAddress, actionId);
  const graph = actionGraphSchema.safeParse(row.draftGraph);
  if (!graph.success) {
    throw new PortError("graph_invalid", "The saved graph is not in the expected format.");
  }
  const connected = await connectedIntegrationIds(ownerAddress);
  const ports = getPorts({ ownerAddress });
  const controller = new AbortController();
  signal?.addEventListener("abort", () => controller.abort(), { once: true });
  const encoder = new TextEncoder();
  let closed = false;

  return new ReadableStream<Uint8Array>({
    async start(stream) {
      const send = (event: TraceEvent) => {
        if (!closed) {
          stream.enqueue(encoder.encode(line(event)));
        }
      };
      try {
        await execute(graph.data, request.input ?? {}, ports, {
          context: {
            mode: "test",
            ownerAddress,
            actionVersionId: "draft",
            executionId: crypto.randomUUID(),
          },
          observer: send,
          signal: controller.signal,
          connectedIntegrations: connected,
        });
      } catch (error) {
        if (!isAbortError(error)) {
          console.error(`[agei] test run failed: ${error instanceof Error ? error.message : "unknown"}`);
          send({
            type: "done",
            result: {
              status: "failed",
              error: { code: "internal_error", message: "The test run failed unexpectedly." },
              trace: [],
            },
          });
        }
      } finally {
        if (!closed) {
          closed = true;
          stream.close();
        }
      }
    },
    cancel() {
      closed = true;
      controller.abort();
    },
  });
}
