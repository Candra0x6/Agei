import { z } from "zod";
import { errorCodeSchema, type ErrorCode } from "./errors";
import { nodeTypeSchema } from "./graph";
import { hexSchema, type Hex } from "./primitives";
import {
  type PaymentRequired,
  paymentRequiredSchema,
  paymentRequirementsSchema,
  type SettlementResponse,
  settlementResponseSchema,
} from "./x402";

export const nodeRunSchema = z.object({
  nodeId: z.string(),
  type: nodeTypeSchema,
  status: z.enum(["succeeded", "failed", "skipped", "pending"]),
  startedAt: z.number(),
  durationMs: z.number(),
  inputSummary: z.unknown(),
  outputSummary: z.unknown(),
  error: z.object({ code: errorCodeSchema, message: z.string() }).optional(),
  simulated: z.boolean().optional(),
});

export const executionResultSchema = z.object({
  status: z.enum(["succeeded", "failed", "payment_required", "pending_approval"]),
  output: z.unknown().optional(),
  approvalId: z.string().optional(),
  error: z
    .object({ code: errorCodeSchema, message: z.string(), nodeId: z.string().optional() })
    .optional(),
  requirements: paymentRequirementsSchema.optional(),
  payment: settlementResponseSchema.optional(),
  trace: z.array(nodeRunSchema),
});

export const traceEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("node_started"), nodeId: z.string(), at: z.number() }),
  z.object({ type: z.literal("node_finished"), run: nodeRunSchema }),
  z.object({ type: z.literal("done"), result: executionResultSchema }),
]);

export const toolCallResultSchema = z.object({
  isError: z.boolean(),
  content: z.array(z.object({ type: z.literal("text"), text: z.string() })),
  structuredContent: z.unknown().optional(),
  _meta: z.record(z.string(), z.unknown()).optional(),
});

export type NodeRun = z.infer<typeof nodeRunSchema>;
export type ExecutionResult = z.infer<typeof executionResultSchema>;
export type TraceEvent = z.infer<typeof traceEventSchema>;
export type ToolCallResult = z.infer<typeof toolCallResultSchema>;

export const pendingApprovalContentSchema = z.object({
  status: z.literal("pending_approval"),
  approvalId: z.string(),
  summary: z.string(),
  expiresAt: z.string(),
});

export type PendingApprovalContent = z.infer<typeof pendingApprovalContentSchema>;

export type ToolOutcome =
  | { kind: "ok"; output: unknown; payment?: SettlementResponse }
  | ({ kind: "pending_approval" } & PendingApprovalContent)
  | { kind: "payment_required"; required: PaymentRequired }
  | { kind: "error"; code: ErrorCode; message: string; details?: unknown; transaction?: Hex };

const toolErrorSchema = z.object({
  error: z.object({
    code: errorCodeSchema,
    message: z.string(),
    details: z.unknown().optional(),
    transaction: hexSchema.optional(),
  }),
});

export function readToolResult(result: ToolCallResult): ToolOutcome {
  if (!result.isError) {
    const pending = pendingApprovalContentSchema.safeParse(result.structuredContent);
    if (pending.success) {
      return { kind: "pending_approval", ...pending.data };
    }
    const response = settlementResponseSchema.safeParse(result._meta?.["x402/payment-response"]);
    return { kind: "ok", output: result.structuredContent, payment: response.success ? response.data : undefined };
  }
  const required = paymentRequiredSchema.safeParse(result.structuredContent);
  if (required.success) {
    return { kind: "payment_required", required: required.data };
  }
  const failure = toolErrorSchema.safeParse(result.structuredContent);
  if (failure.success) {
    return { kind: "error", ...failure.data.error };
  }
  return { kind: "error", code: "internal_error", message: result.content[0]?.text ?? "The tool call failed." };
}
