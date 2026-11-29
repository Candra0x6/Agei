import {
  type Address,
  type Agent,
  type AgentGrantParams,
  CHAIN,
  DEFAULT_SLIPPAGE_BPS,
  type DelegateMode,
  formatQusdcCompact,
  isAddress,
  MAX_ALLOWANCE_ATOMIC,
  MAX_NODE_SLIPPAGE_BPS,
  shortAddress,
  type TemplateKind,
  toAddress,
  TOKENS,
  tryParseQusdc,
  type TxSummary,
  ZERO_ADDRESS,
} from "@/lib/contracts";
import { EXPIRY_OPTIONS, formatDuration, formatUtc, PERIOD_OPTIONS, periodNoun } from "./format";

export const KEEP_EXPIRY = "keep";
export const MAX_LABEL_LENGTH = 40;
export const MAX_LIST_ENTRIES = 16;
export const MAX_SLIPPAGE_BPS = MAX_NODE_SLIPPAGE_BPS;
export const DEFAULT_PERIOD_SECONDS = PERIOD_OPTIONS[1].seconds;
export const DEFAULT_EXPIRY_SECONDS = EXPIRY_OPTIONS[1].seconds;
export const DEFAULT_PER_CALL = "0.05";
export const DEFAULT_PER_PERIOD = "0.10";

export type GrantFormValues = {
  label: string;
  mode: DelegateMode;
  externalDelegate: string;
  allowedActionIds: string[];
  templates: TemplateKind[];
  perCall: string;
  perPeriod: string;
  periodSeconds: string;
  expirySeconds: string;
  recipients: Address[];
  assetsOut: Address[];
  slippagePercent: string;
};

export type GrantFormField =
  | "label"
  | "externalDelegate"
  | "allowedActionIds"
  | "templates"
  | "perCall"
  | "perPeriod"
  | "periodSeconds"
  | "expirySeconds"
  | "recipients"
  | "assetsOut"
  | "slippagePercent";

export type GrantFormErrors = Partial<Record<GrantFormField, string>>;

export type ValidGrantForm = {
  label: string;
  mode: DelegateMode;
  externalDelegate: Address | null;
  allowedActionIds: string[];
  grant: AgentGrantParams;
  perCall: bigint;
  perPeriod: bigint;
};

export type GrantFormResult = { ok: true; value: ValidGrantForm } | { ok: false; errors: GrantFormErrors };

export type AmountResult = { ok: true; value: bigint } | { ok: false; error: string };

export function parseAmountInput(raw: string): AmountResult {
  const trimmed = raw.trim();
  if (trimmed === "") {
    return { ok: false, error: "Enter an amount." };
  }
  const parsed = tryParseQusdc(trimmed);
  if (parsed === null) {
    return { ok: false, error: "Use a number with at most 6 decimals, for example 0.05." };
  }
  if (parsed <= 0n) {
    return { ok: false, error: "Enter an amount above 0." };
  }
  if (parsed > MAX_ALLOWANCE_ATOMIC) {
    return { ok: false, error: "Choose 10,000 QUSDC or less. Unlimited amounts are not offered." };
  }
  return { ok: true, value: parsed };
}

export type SlippageResult = { ok: true; bps: number } | { ok: false; error: string };

const SLIPPAGE_PATTERN = /^(\d+)(?:\.(\d{1,2}))?$/;

export function parseSlippagePercent(raw: string): SlippageResult {
  const match = SLIPPAGE_PATTERN.exec(raw.trim());
  if (!match) {
    return { ok: false, error: "Use a percentage with up to 2 decimals, for example 0.5." };
  }
  const bps = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  if (bps <= 0) {
    return { ok: false, error: "Slippage must be above 0 percent." };
  }
  if (bps > MAX_SLIPPAGE_BPS) {
    return { ok: false, error: `Slippage can be at most ${MAX_SLIPPAGE_BPS / 100} percent.` };
  }
  return { ok: true, bps };
}

export function slippagePercentText(bps: number): string {
  return String(bps / 100);
}

export type AddressListResult = { ok: true; addresses: Address[]; added: number } | { ok: false; error: string };

export function addAddresses(current: readonly Address[], raw: string): AddressListResult {
  const items = raw.split(/[\s,;]+/).filter((item) => item !== "");
  if (items.length === 0) {
    return { ok: false, error: "Paste an address that starts with 0x." };
  }
  const next = [...current];
  let added = 0;
  for (const item of items) {
    if (!isAddress(item)) {
      return { ok: false, error: `${shortAddress(item)} is not a valid address. Use 0x followed by 40 hex characters.` };
    }
    const address = toAddress(item);
    if (address === ZERO_ADDRESS) {
      return { ok: false, error: "The zero address cannot be a recipient." };
    }
    if (!next.includes(address)) {
      next.push(address);
      added += 1;
    }
  }
  if (next.length > MAX_LIST_ENTRIES) {
    return { ok: false, error: `Add at most ${MAX_LIST_ENTRIES} recipients.` };
  }
  if (added === 0) {
    return { ok: false, error: "That recipient is already on the list." };
  }
  return { ok: true, addresses: next, added };
}

export function removeAddress(current: readonly Address[], address: Address): Address[] {
  return current.filter((candidate) => candidate !== address);
}

export function defaultGrantValues(allowedActionIds: readonly string[]): GrantFormValues {
  return {
    label: "",
    mode: "managed",
    externalDelegate: "",
    allowedActionIds: [...allowedActionIds],
    templates: ["transfer", "swap"],
    perCall: DEFAULT_PER_CALL,
    perPeriod: DEFAULT_PER_PERIOD,
    periodSeconds: String(DEFAULT_PERIOD_SECONDS),
    expirySeconds: String(DEFAULT_EXPIRY_SECONDS),
    recipients: [],
    assetsOut: [TOKENS.WQIE.address],
    slippagePercent: slippagePercentText(DEFAULT_SLIPPAGE_BPS),
  };
}

export function valuesFromAgent(agent: Agent, nowSeconds: number): GrantFormValues {
  const { grant } = agent;
  const stillValid = grant.expiresAt === 0 || grant.expiresAt > nowSeconds;
  return {
    label: agent.label,
    mode: agent.delegateMode,
    externalDelegate: agent.delegateMode === "external" ? agent.delegateAddress : "",
    allowedActionIds: [...agent.allowedActionIds],
    templates: [...grant.templates],
    perCall: formatQusdcCompact(grant.perTxLimit),
    perPeriod: formatQusdcCompact(grant.periodLimit),
    periodSeconds: String(grant.periodSeconds),
    expirySeconds: stillValid ? KEEP_EXPIRY : String(DEFAULT_EXPIRY_SECONDS),
    recipients: [...grant.recipients],
    assetsOut: [...grant.assetsOut],
    slippagePercent: slippagePercentText(grant.maxSlippageBps),
  };
}

export type ValidateOptions = {
  nowSeconds: number;
  keepExpiresAt?: number;
  requireLabel?: boolean;
};

export function validateGrantForm(values: GrantFormValues, options: ValidateOptions): GrantFormResult {
  const errors: GrantFormErrors = {};

  const label = values.label.trim();
  if (options.requireLabel !== false) {
    if (label === "") {
      errors.label = "Give the agent a name so you can recognise it later.";
    } else if (label.length > MAX_LABEL_LENGTH) {
      errors.label = `Use at most ${MAX_LABEL_LENGTH} characters.`;
    }
  }

  let externalDelegate: Address | null = null;
  if (values.mode === "external") {
    const candidate = values.externalDelegate.trim();
    if (!isAddress(candidate) || toAddress(candidate) === ZERO_ADDRESS) {
      errors.externalDelegate = "Paste the address of the key your agent signs with: 0x followed by 40 hex characters.";
    } else {
      externalDelegate = toAddress(candidate);
    }
  }

  if (values.allowedActionIds.length === 0) {
    errors.allowedActionIds = "Choose at least one action this agent may call.";
  }
  if (values.templates.length === 0) {
    errors.templates = "Choose at least one thing this agent may do.";
  }

  const perCall = parseAmountInput(values.perCall);
  if (!perCall.ok) {
    errors.perCall = perCall.error;
  }
  const perPeriod = parseAmountInput(values.perPeriod);
  if (!perPeriod.ok) {
    errors.perPeriod = perPeriod.error;
  }
  if (perCall.ok && perPeriod.ok && perPeriod.value < perCall.value) {
    errors.perPeriod = "The period limit must be at least the per-call limit, otherwise one call could never fit.";
  }

  const periodSeconds = Number(values.periodSeconds);
  if (!Number.isInteger(periodSeconds) || periodSeconds <= 0) {
    errors.periodSeconds = "Choose a period longer than zero.";
  }

  let expiresAt = 0;
  if (values.expirySeconds === KEEP_EXPIRY && options.keepExpiresAt !== undefined) {
    expiresAt = options.keepExpiresAt;
  } else {
    const expirySeconds = Number(values.expirySeconds);
    if (!Number.isInteger(expirySeconds) || expirySeconds <= 0) {
      errors.expirySeconds = "Choose when this permission should stop working.";
    } else {
      expiresAt = options.nowSeconds + expirySeconds;
    }
  }

  if (values.recipients.length > MAX_LIST_ENTRIES) {
    errors.recipients = `Add at most ${MAX_LIST_ENTRIES} recipients.`;
  }

  let slippageBps = DEFAULT_SLIPPAGE_BPS;
  if (values.templates.includes("swap")) {
    const slippage = parseSlippagePercent(values.slippagePercent);
    if (slippage.ok) {
      slippageBps = slippage.bps;
    } else {
      errors.slippagePercent = slippage.error;
    }
    if (values.assetsOut.length === 0) {
      errors.assetsOut = "Allow at least one output asset, or turn swaps off.";
    }
  }

  if (Object.keys(errors).length > 0 || !perCall.ok || !perPeriod.ok) {
    return { ok: false, errors };
  }

  const templates: TemplateKind[] = (["transfer", "swap"] as const).filter((template) => values.templates.includes(template));

  return {
    ok: true,
    value: {
      label,
      mode: values.mode,
      externalDelegate,
      allowedActionIds: [...values.allowedActionIds],
      perCall: perCall.value,
      perPeriod: perPeriod.value,
      grant: {
        token: TOKENS.QUSDC.address,
        perTxLimit: perCall.value.toString(),
        periodLimit: perPeriod.value.toString(),
        periodSeconds,
        expiresAt,
        templates,
        recipients: [...values.recipients],
        recipientAllowlistOn: values.recipients.length > 0,
        assetsOut: [...values.assetsOut],
        maxSlippageBps: slippageBps,
      },
    },
  };
}

export function diffAddresses(current: readonly Address[], next: readonly Address[]) {
  return {
    add: next.filter((address) => !current.includes(address)),
    remove: current.filter((address) => !next.includes(address)),
  };
}

function sameSet(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((item) => right.includes(item));
}

export type GrantChanges = { onChain: boolean; offChain: boolean };

export function grantChanges(agent: Agent, next: ValidGrantForm): GrantChanges {
  const current = agent.grant;
  const target = next.grant;
  const onChain =
    current.perTxLimit !== target.perTxLimit ||
    current.periodLimit !== target.periodLimit ||
    current.periodSeconds !== target.periodSeconds ||
    current.expiresAt !== target.expiresAt ||
    current.maxSlippageBps !== target.maxSlippageBps ||
    !sameSet(current.templates, target.templates) ||
    !sameSet(current.recipients, target.recipients) ||
    !sameSet(current.assetsOut, target.assetsOut);
  const offChain = agent.label !== next.label || !sameSet(agent.allowedActionIds, next.allowedActionIds);
  return { onChain, offChain };
}

export function committedLimit(agents: readonly Agent[], exceptId: string | null): bigint {
  return agents
    .filter((agent) => agent.status === "active" && agent.id !== exceptId)
    .reduce((total, agent) => total + BigInt(agent.grant.periodLimit), 0n);
}

export function templatesText(templates: readonly TemplateKind[]): string {
  return templates.map((template) => (template === "transfer" ? "Transfer" : "Swap")).join(" and ");
}

export type ReviewContext = {
  nowSeconds: number;
  actionNames: ReadonlyMap<string, string>;
};

export function grantReview(value: ValidGrantForm, context: ReviewContext): TxSummary {
  const { grant } = value;
  const period = periodNoun(grant.periodSeconds);
  const names = value.allowedActionIds.map((id) => context.actionNames.get(id) ?? id).join(", ");
  const lines: { label: string; value: string }[] = [
    { label: "Agent", value: value.label },
    {
      label: "Signs with",
      value: value.mode === "managed" ? "A key Agei creates for you" : shortAddress(value.externalDelegate ?? ZERO_ADDRESS),
    },
    { label: "May call", value: names },
    { label: "Can", value: templatesText(grant.templates) },
    { label: "Token", value: "QUSDC, which stays in your wallet" },
    { label: "Per call up to", value: `${formatQusdcCompact(grant.perTxLimit)} QUSDC` },
    { label: `Per ${period} up to`, value: `${formatQusdcCompact(grant.periodLimit)} QUSDC` },
    {
      label: "Expires",
      value:
        grant.expiresAt === 0
          ? "Never"
          : `${formatDuration(Math.max(0, grant.expiresAt - context.nowSeconds))} from now, ${formatUtc(grant.expiresAt)}`,
    },
  ];
  if (grant.templates.includes("transfer")) {
    lines.push({
      label: "Recipients",
      value: grant.recipients.length === 0 ? "Any address, up to the caps" : `${grant.recipients.length} allowed: ${grant.recipients.map((address) => shortAddress(address)).join(", ")}`,
    });
  }
  if (grant.templates.includes("swap")) {
    lines.push(
      {
        label: "Output assets",
        value: grant.assetsOut.map((asset) => (asset === TOKENS.WQIE.address ? "WQIE, wrapped QIE" : shortAddress(asset))).join(", "),
      },
      { label: "Slippage up to", value: `${slippagePercentText(grant.maxSlippageBps)} percent` },
    );
  }
  lines.push({ label: "Network", value: `${CHAIN.name} ${CHAIN.id}` });
  return { title: `Let ${value.label} act within these limits`, lines };
}
