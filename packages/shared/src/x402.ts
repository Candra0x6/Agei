import { z } from "zod";
import { PortError } from "./errors";
import { addressSchema, bytes32Schema, caip2Schema, hexSchema } from "./primitives";

export const PAYMENT_HEADERS = {
  required: "PAYMENT-REQUIRED",
  signature: "PAYMENT-SIGNATURE",
  response: "PAYMENT-RESPONSE",
} as const;

export const MCP_PAYMENT_META = {
  payment: "x402/payment",
  response: "x402/payment-response",
} as const;

export const paymentRequirementsSchema = z.object({
  scheme: z.literal("exact"),
  network: caip2Schema,
  asset: addressSchema,
  amount: z.string().regex(/^\d+$/),
  payTo: addressSchema,
  maxTimeoutSeconds: z.number().int().positive(),
  extra: z.object({
    assetTransferMethod: z.literal("qie-gate"),
    gate: addressSchema,
    name: z.literal("AgeiGate"),
    version: z.literal("1"),
    resourceId: bytes32Schema,
    facilitator: addressSchema.optional(),
  }),
});

export const paymentResourceSchema = z.object({
  url: z.string(),
  description: z.string(),
  mimeType: z.string(),
});

export const paymentRequiredSchema = z.object({
  x402Version: z.literal(2),
  error: z.string().optional(),
  resource: paymentResourceSchema,
  accepts: z.array(paymentRequirementsSchema).min(1),
  extensions: z.record(z.string(), z.unknown()).optional(),
});

export const intentJsonSchema = z.object({
  owner: addressSchema,
  agent: addressSchema,
  kind: z.union([z.literal(0), z.literal(1)]),
  token: addressSchema,
  recipient: addressSchema,
  assetOut: addressSchema,
  amount: z.string().regex(/^\d+$/),
  minOut: z.string().regex(/^\d+$/),
  resourceId: bytes32Schema,
  nonce: bytes32Schema,
  validAfter: z.number().int().nonnegative(),
  validBefore: z.number().int().nonnegative(),
});

export const qiePaymentPayloadSchema = z.object({
  intent: intentJsonSchema,
  signature: hexSchema,
});

export const paymentPayloadSchema = z.object({
  x402Version: z.literal(2),
  resource: paymentResourceSchema.optional(),
  accepted: paymentRequirementsSchema,
  payload: qiePaymentPayloadSchema,
  extensions: z.record(z.string(), z.unknown()).optional(),
});

export const settlementResponseSchema = z.object({
  success: z.boolean(),
  errorReason: z.string().optional(),
  payer: addressSchema.optional(),
  transaction: z.union([hexSchema, z.literal("")]),
  network: caip2Schema,
  amount: z.string().optional(),
});

export const verifyResponseSchema = z.object({
  isValid: z.boolean(),
  invalidReason: z.string().optional(),
  payer: addressSchema.optional(),
});

export type PaymentRequirements = z.infer<typeof paymentRequirementsSchema>;
export type PaymentResource = z.infer<typeof paymentResourceSchema>;
export type PaymentRequired = z.infer<typeof paymentRequiredSchema>;
export type IntentJson = z.infer<typeof intentJsonSchema>;
export type QiePaymentPayload = z.infer<typeof qiePaymentPayloadSchema>;
export type PaymentPayload = z.infer<typeof paymentPayloadSchema>;
export type SettlementResponse = z.infer<typeof settlementResponseSchema>;
export type VerifyResponse = z.infer<typeof verifyResponseSchema>;

function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

function base64ToUtf8(encoded: string): string {
  const binary = atob(encoded);
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function encodeHeader(value: unknown): string {
  return utf8ToBase64(JSON.stringify(value));
}

export function decodeHeader<S extends z.ZodType>(header: string, schema: S): z.output<S> {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(base64ToUtf8(header));
  } catch {
    throw new PortError("validation_failed", "The payment header is not valid Base64 JSON.");
  }
  const result = schema.safeParse(parsedJson);
  if (!result.success) {
    throw new PortError("validation_failed", "The payment header does not match the x402 format.", {
      details: result.error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })),
    });
  }
  return result.data;
}
