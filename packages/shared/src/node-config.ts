import { z } from "zod";
import { DEFAULT_SLIPPAGE_BPS, MAX_NODE_SLIPPAGE_BPS } from "./constants";
import { type GraphNode, type NodeType } from "./graph";
import { tryParseQusdc } from "./money";
import { addressSchema } from "./primitives";

const required = (message = "is required") => z.string().trim().min(1, message);

const metaShape = {
  title: z.string().max(60).optional(),
  note: z.string().max(200).optional(),
};

const INPUT_NAME_PATTERN = /^[a-zA-Z_][a-zA-Z0-9_]{0,39}$/;

export const TRIGGER_INPUT_TYPES = ["string", "number", "boolean", "address"] as const;
export type TriggerInputType = (typeof TRIGGER_INPUT_TYPES)[number];

export const triggerInputSchema = z.object({
  name: z.string().regex(INPUT_NAME_PATTERN, "must start with a letter and use only letters, digits and _"),
  type: z.enum(TRIGGER_INPUT_TYPES),
  required: z.boolean(),
  description: z.string().max(200),
});

export const triggerConfigSchema = z
  .object({ ...metaShape, inputs: z.array(triggerInputSchema) })
  .superRefine((config, ctx) => {
    const seen = new Set<string>();
    config.inputs.forEach((input, index) => {
      if (seen.has(input.name)) {
        ctx.addIssue({ code: "custom", path: ["inputs", index, "name"], message: "is used twice" });
      }
      seen.add(input.name);
    });
  });

export const respondConfigSchema = z.object({
  ...metaShape,
  fields: z
    .array(
      z.object({
        name: z.string().regex(INPUT_NAME_PATTERN, "must start with a letter and use only letters, digits and _"),
        value: z.string(),
      }),
    )
    .min(1, "needs at least one field"),
});

export const apiRequestConfigSchema = z.object({
  ...metaShape,
  method: z.enum(["GET", "POST"]),
  url: required(),
  headers: z.record(z.string(), z.string()),
  body: z.string().optional(),
  responseType: z.enum(["json", "text"]),
  timeoutMs: z.number().int().min(100).max(10_000).optional(),
});

export const CONDITION_OPERATORS = ["eq", "neq", "gt", "gte", "lt", "lte", "contains", "exists"] as const;
export type ConditionOperator = (typeof CONDITION_OPERATORS)[number];

export const conditionConfigSchema = z
  .object({
    ...metaShape,
    left: required(),
    operator: z.enum(CONDITION_OPERATORS),
    right: z.string().optional(),
  })
  .superRefine((config, ctx) => {
    if (config.operator !== "exists" && (config.right === undefined || config.right.trim() === "")) {
      ctx.addIssue({ code: "custom", path: ["right"], message: "is required for this operator" });
    }
  });

export const qieWalletConfigSchema = z.object({
  ...metaShape,
  address: required(),
  tokens: z.array(z.enum(["QIE", "QUSDC", "WQIE"])).min(1, "needs at least one token"),
});

export const x402PaymentConfigSchema = z.object({
  ...metaShape,
  amount: z
    .string()
    .refine((value) => {
      const parsed = tryParseQusdc(value);
      return parsed !== null && parsed > 0n;
    }, "must be a QUSDC amount above 0 with at most 6 decimals"),
  token: z.string(),
  payTo: z.union([z.literal("owner"), addressSchema]),
  description: z.string().max(200).optional(),
});

export const qieIdConfigSchema = z.object({ ...metaShape, name: required() });

const TEMPLATE_MARKER = "{{";

const qusdcAmountField = z
  .string()
  .trim()
  .min(1, "is required")
  .refine((value) => {
    if (value.includes(TEMPLATE_MARKER)) {
      return true;
    }
    const parsed = tryParseQusdc(value);
    return parsed !== null && parsed > 0n;
  }, "must be a QUSDC amount above 0 with at most 6 decimals");

export const qusdcTransferConfigSchema = z.object({
  ...metaShape,
  to: required(),
  amount: qusdcAmountField,
});

export const qiedexQuoteConfigSchema = z.object({
  ...metaShape,
  tokenIn: z.literal("QUSDC"),
  tokenOut: z.literal("WQIE"),
  amountIn: qusdcAmountField,
});

export const qiedexSwapConfigSchema = z.object({
  ...metaShape,
  tokenIn: z.literal("QUSDC"),
  tokenOut: z.literal("WQIE"),
  amountIn: qusdcAmountField,
  slippageBps: z.number().int().min(0).max(MAX_NODE_SLIPPAGE_BPS),
});

export const x402CallConfigSchema = z.object({
  ...metaShape,
  url: required(),
  method: z.enum(["GET", "POST"]),
  body: z.string().optional(),
  maxAmount: qusdcAmountField,
});

export const nodeConfigSchemas = {
  trigger: triggerConfigSchema,
  respond: respondConfigSchema,
  condition: conditionConfigSchema,
  qie_wallet: qieWalletConfigSchema,
  qusdc_transfer: qusdcTransferConfigSchema,
  qiedex_quote: qiedexQuoteConfigSchema,
  qiedex_swap: qiedexSwapConfigSchema,
  qie_id: qieIdConfigSchema,
  api_request: apiRequestConfigSchema,
  x402_payment: x402PaymentConfigSchema,
  x402_call: x402CallConfigSchema,
} as const satisfies Record<NodeType, z.ZodType>;

export type NodeConfigMap = { [T in NodeType]: z.infer<(typeof nodeConfigSchemas)[T]> };
export type NodeConfig<T extends NodeType> = NodeConfigMap[T];

export type ConfigIssue = { path: string; message: string };

export type ParsedConfig<T extends NodeType> =
  | { ok: true; data: NodeConfig<T> }
  | { ok: false; issues: ConfigIssue[] };

export function parseNodeConfig<T extends NodeType>(type: T, config: unknown): ParsedConfig<T> {
  const schema: z.ZodType = nodeConfigSchemas[type];
  const result = schema.safeParse(config);
  if (result.success) {
    return { ok: true, data: result.data as NodeConfig<T> };
  }
  return {
    ok: false,
    issues: result.error.issues.map((issue) => ({
      path: issue.path.map(String).join("."),
      message: issue.message,
    })),
  };
}

export function defaultConfig(type: NodeType): Record<string, unknown> {
  switch (type) {
    case "trigger":
      return { inputs: [] };
    case "respond":
      return { fields: [{ name: "result", value: "" }] };
    case "api_request":
      return { method: "GET", url: "https://api.example.com/", headers: {}, responseType: "json" };
    case "condition":
      return { left: "", operator: "exists" };
    case "qie_wallet":
      return { address: "", tokens: ["QIE", "QUSDC"] };
    case "x402_payment":
      return { amount: "0.01", token: "QUSDC", payTo: "owner" };
    case "qie_id":
      return { name: "" };
    case "qusdc_transfer":
      return { to: "", amount: "" };
    case "qiedex_quote":
      return { tokenIn: "QUSDC", tokenOut: "WQIE", amountIn: "0.05" };
    case "qiedex_swap":
      return { tokenIn: "QUSDC", tokenOut: "WQIE", amountIn: "0.05", slippageBps: DEFAULT_SLIPPAGE_BPS };
    case "x402_call":
      return { url: "", method: "GET", maxAmount: "0.05" };
  }
}

export function nodeTitleOverride(node: GraphNode): string | undefined {
  const title = node.config.title;
  return typeof title === "string" && title.trim() !== "" ? title.trim() : undefined;
}
