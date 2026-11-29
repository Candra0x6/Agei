"use client";

import { Plus, ShieldCheck, Trash2, TriangleAlert, X } from "lucide-react";
import { type KeyboardEvent, useId, useMemo, useRef, useState } from "react";
import { Skeleton } from "@/components/feedback/skeleton";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { SimpleSelect } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  fieldLevelIssue,
  type KeyValueRow,
  messageFor,
  numberFromText,
  OPERATOR_LABELS,
  recordToRows,
  rowsToRecord,
  TRIGGER_TYPE_LABELS,
  withValue,
} from "@/lib/builder/config-form";
import { percentFromBps, quoteAmountFor, quoteNote, slippageBpsOf } from "@/lib/builder/quote-preview";
import { labelFor } from "@/lib/builder/summary";
import {
  type ConfigIssue,
  componentFor,
  CONDITION_OPERATORS,
  formatQusdcCompact,
  formatWqieCompact,
  isPortError,
  listTemplateTokens,
  MAX_NODE_SLIPPAGE_BPS,
  type NodeType,
  parseNodeConfig,
  TRIGGER_INPUT_TYPES,
  type UiHint,
} from "@/lib/contracts";
import { useSwapQuote } from "@/lib/queries";
import { cn } from "@/lib/utils/cn";
import { useBuilderStore } from "@/stores/builder";
import { NODE_ICONS } from "./node-icons";
import { isReferenceSafeName, replaceTriggerReference } from "./studio-node-meta";
import { useStudioStore } from "./studio-store";
import { useStudioValidation } from "./studio-validation";
import { TemplateInput } from "./template-input";

type Config = Record<string, unknown>;

type FieldsProps = {
  id: string;
  config: Config;
  issues: readonly ConfigIssue[];
  commit: (next: Config) => void;
};

function asRecord(value: unknown): Config | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value))
    : null;
}

function textOf(config: Config, key: string): string {
  const value = config[key];
  return typeof value === "string" ? value : "";
}

function recordsOf(value: unknown): Config[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((entry): Config[] => {
    const record = asRecord(entry);
    return record === null ? [] : [record];
  });
}

function problem(issues: readonly ConfigIssue[], key: string, label: string): string | undefined {
  const message = fieldLevelIssue(issues, key);
  return message === undefined ? undefined : messageFor(label, message);
}

function TriggerFields({ id, config, issues, commit }: FieldsProps) {
  const graph = useBuilderStore((state) => state.graph);
  const updateConfig = useBuilderStore((state) => state.updateConfig);
  const inputs = recordsOf(config.inputs);
  const first = inputs[0];
  const name = first === undefined ? "" : textOf(first, "name");
  const type = first === undefined ? "address" : textOf(first, "type") || "address";

  function writeFirst(patch: Config) {
    const base: Config = first ?? { name: "", type: "address", required: true, description: "" };
    commit({ ...config, inputs: [{ ...base, ...patch }, ...inputs.slice(1)] });
  }

  function rename(next: string) {
    writeFirst({ name: next });
    if (name !== next && isReferenceSafeName(name) && isReferenceSafeName(next)) {
      for (const node of graph.nodes) {
        if (node.id === id) {
          continue;
        }
        const rewritten = asRecord(replaceTriggerReference(node.config, name, next));
        if (rewritten !== null && JSON.stringify(rewritten) !== JSON.stringify(node.config)) {
          updateConfig(node.id, rewritten);
        }
      }
    }
  }

  const nameIssue = issues.find((issue) => issue.path.startsWith("inputs.0.name"))?.message;

  return (
    <>
      <Field label="Input name" error={nameIssue === undefined ? undefined : messageFor("The name", nameIssue)}>
        <Input mono value={name} onChange={(event) => rename(event.target.value)} spellCheck={false} />
      </Field>
      <Field label="Type">
        <SimpleSelect
          value={type}
          onValueChange={(value) => writeFirst({ type: value })}
          options={TRIGGER_INPUT_TYPES.map((option) => ({
            value: option,
            label: TRIGGER_TYPE_LABELS[option] ?? option,
          }))}
        />
      </Field>
    </>
  );
}

const WALLET_TOKENS = ["QIE", "QUSDC", "WQIE"] as const;

function WalletFields({ id, config, issues, commit }: FieldsProps) {
  const graph = useBuilderStore((state) => state.graph);
  const tokens = useMemo(() => listTemplateTokens(graph, id), [graph, id]);
  const selected = Array.isArray(config.tokens)
    ? config.tokens.filter((token): token is string => typeof token === "string")
    : [];

  function toggle(token: string) {
    const next = selected.includes(token)
      ? selected.filter((entry) => entry !== token)
      : WALLET_TOKENS.filter((entry) => entry === token || selected.includes(entry));
    commit({ ...config, tokens: next });
  }

  return (
    <>
      <Field label="Wallet address" error={problem(issues, "address", "The address")}>
        <TemplateInput
          value={textOf(config, "address")}
          tokens={tokens}
          placeholder="{{trigger.address}}"
          onChange={(value) => commit({ ...config, address: value })}
        />
      </Field>
      <div className="flex flex-col gap-1.5">
        <span className="text-control font-semibold">Balances</span>
        <div className="flex gap-1.5" role="group" aria-label="Balances to read">
          {WALLET_TOKENS.map((token) => {
            const on = selected.includes(token);
            return (
              <button
                key={token}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(token)}
                className={cn(
                  "inline-flex h-8 items-center rounded-pill border px-3 font-mono text-[12px] leading-none transition-colors duration-200 pointer-coarse:h-11",
                  on
                    ? "border-ink bg-ink text-pill-ink"
                    : "border-hairline-strong text-ink-2 hover:border-ink-3 hover:text-ink",
                )}
              >
                {token}
              </button>
            );
          })}
        </div>
        {problem(issues, "tokens", "Balances") !== undefined ? (
          <p className="text-control text-bad">{problem(issues, "tokens", "Balances")}</p>
        ) : null}
      </div>
    </>
  );
}

function ConditionFields({ id, config, issues, commit }: FieldsProps) {
  const graph = useBuilderStore((state) => state.graph);
  const tokens = useMemo(() => listTemplateTokens(graph, id), [graph, id]);
  const operator = textOf(config, "operator") || "exists";

  return (
    <>
      <Field label="If this value" error={problem(issues, "left", "The value")}>
        <TemplateInput
          value={textOf(config, "left")}
          tokens={tokens}
          placeholder="{{wallet.output.balances.QUSDC.raw}}"
          onChange={(value) => commit({ ...config, left: value })}
        />
      </Field>
      <Field label="Rule">
        <SimpleSelect
          value={operator}
          onValueChange={(value) => commit({ ...config, operator: value })}
          options={CONDITION_OPERATORS.map((option) => ({
            value: option,
            label: OPERATOR_LABELS[option] ?? option,
          }))}
        />
      </Field>
      {operator === "exists" ? null : (
        <Field label="Compare with" error={problem(issues, "right", "The comparison")}>
          <TemplateInput
            value={textOf(config, "right")}
            tokens={tokens}
            placeholder="0"
            onChange={(value) => commit({ ...config, right: value })}
          />
        </Field>
      )}
    </>
  );
}

function PaymentFields({ config, issues, commit }: FieldsProps) {
  const payTo = textOf(config, "payTo");
  const mode = payTo === "owner" || payTo === "" ? "owner" : "address";
  const payToIssue = fieldLevelIssue(issues, "payTo");

  return (
    <>
      <Field label="Price per call" error={problem(issues, "amount", "The price")}>
        <div className="relative">
          <Input
            mono
            inputMode="decimal"
            className="pr-16"
            value={textOf(config, "amount")}
            onChange={(event) => commit({ ...config, amount: event.target.value })}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 font-mono text-label text-ink-3"
          >
            QUSDC
          </span>
        </div>
      </Field>
      <Field
        label="Paid to"
        error={payToIssue === undefined || mode === "owner" ? undefined : "Enter a 0x address with 40 hex digits."}
      >
        <div className="flex flex-col gap-2">
          <SimpleSelect
            value={mode}
            onValueChange={(value) => commit({ ...config, payTo: value === "owner" ? "owner" : "" })}
            options={[
              { value: "owner", label: "Me" },
              { value: "address", label: "Another address" },
            ]}
          />
          {mode === "address" ? (
            <Input
              mono
              aria-label="Payee address"
              placeholder="0x…"
              value={payTo}
              spellCheck={false}
              onChange={(event) => commit({ ...config, payTo: event.target.value.trim() })}
            />
          ) : null}
        </div>
      </Field>
    </>
  );
}

function RespondFields({ id, config, issues, commit }: FieldsProps) {
  const graph = useBuilderStore((state) => state.graph);
  const tokens = useMemo(() => listTemplateTokens(graph, id), [graph, id]);
  const fields = recordsOf(config.fields);

  function write(next: Config[]) {
    commit({ ...config, fields: next });
  }

  function patch(index: number, change: Config) {
    write(fields.map((field, position) => (position === index ? { ...field, ...change } : field)));
  }

  const summary = problem(issues, "fields", "The response");

  return (
    <div className="flex flex-col gap-2">
      <span className="text-control font-semibold">Returned fields</span>
      <ul className="scroll-region flex max-h-60 flex-col gap-2 pr-0.5">
        {fields.map((field, index) => {
          const rowIssue = issues.find((issue) => issue.path === `fields.${index}.name`)?.message;
          return (
            <li key={index} className="flex items-start gap-1.5">
              <Input
                mono
                aria-label={`Field ${index + 1} name`}
                aria-invalid={rowIssue === undefined ? undefined : true}
                title={rowIssue}
                className="w-[88px] shrink-0"
                value={textOf(field, "name")}
                spellCheck={false}
                onChange={(event) => patch(index, { name: event.target.value })}
              />
              <div className="min-w-0 flex-1">
                <TemplateInput
                  aria-label={`Field ${index + 1} value`}
                  value={textOf(field, "value")}
                  tokens={tokens}
                  onChange={(value) => patch(index, { value })}
                />
              </div>
              <Button
                variant="ghost"
                iconOnly
                aria-label={`Remove field ${index + 1}`}
                onClick={() => write(fields.filter((_, position) => position !== index))}
              >
                <X aria-hidden="true" />
              </Button>
            </li>
          );
        })}
      </ul>
      {summary !== undefined ? <p className="text-control text-bad">{summary}</p> : null}
      <Button
        variant="outline"
        size="sm"
        className="self-start"
        leading={<Plus aria-hidden="true" />}
        onClick={() => write([...fields, { name: `field_${fields.length + 1}`, value: "" }])}
      >
        Add field
      </Button>
    </div>
  );
}

function hintOf(type: NodeType, key: string): UiHint | undefined {
  return componentFor(type).uiHints[key];
}

type TemplateFieldProps = FieldsProps & {
  type: NodeType;
  configKey: string;
  errorLabel: string;
  multiline?: boolean;
  showHint?: boolean;
};

function TemplateField({
  id,
  type,
  configKey,
  errorLabel,
  config,
  issues,
  commit,
  multiline = false,
  showHint = true,
}: TemplateFieldProps) {
  const graph = useBuilderStore((state) => state.graph);
  const tokens = useMemo(() => listTemplateTokens(graph, id), [graph, id]);
  const hint = hintOf(type, configKey);
  return (
    <Field
      label={hint?.label ?? configKey}
      hint={showHint ? hint?.helper : undefined}
      error={problem(issues, configKey, errorLabel)}
    >
      <TemplateInput
        value={textOf(config, configKey)}
        tokens={tokens}
        multiline={multiline}
        placeholder={hint?.placeholder}
        onChange={(value) => commit({ ...config, [configKey]: value })}
      />
    </Field>
  );
}

function FixedField({ type, hintKey, value }: { type: NodeType; hintKey: string; value: string }) {
  const hint = hintOf(type, hintKey);
  return (
    <Field label={hint?.label ?? hintKey} hint={hint?.helper}>
      <Input mono disabled readOnly value={value} />
    </Field>
  );
}

function FundsNote({ type, extra }: { type: NodeType; extra?: string }) {
  const text = componentFor(type).permission;
  if (text === undefined) {
    return null;
  }
  return (
    <p className="flex items-start gap-2 rounded-field border border-hairline-strong bg-surface px-3 py-2 text-control text-ink-2">
      <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-ink-3" />
      <span>{extra === undefined ? text : `${text} ${extra}`}</span>
    </p>
  );
}

function QuoteRow({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-control text-ink-2">{label}</dt>
      <dd className="flex items-baseline gap-1">
        <span className="serif-number text-[17px] leading-none tracking-[-0.02em]">{value}</span>
        <span className="font-mono text-label text-ink-3">{unit}</span>
      </dd>
    </div>
  );
}

function QuotePreview({ amountIn, slippageBps }: { amountIn: string; slippageBps: number }) {
  const amount = quoteAmountFor(amountIn);
  const quote = useSwapQuote(amount.atomic, slippageBps);
  const note = quoteNote(amount.source);
  const data = quote.data;
  const signedOut = isPortError(quote.error) && quote.error.code === "unauthorized";
  return (
    <section
      aria-label="Quote preview"
      aria-live="polite"
      className="flex flex-col gap-2 rounded-field border border-hairline-strong bg-surface px-3 py-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="mono-label">Quote preview</h3>
        <span className="font-mono text-label tabular text-ink-3">{formatQusdcCompact(amount.atomic)} QUSDC in</span>
      </div>
      {quote.isError ? (
        signedOut ? (
          <p className="text-control text-ink-2">Connect your wallet to read a live quote.</p>
        ) : (
          <p className="flex flex-wrap items-center gap-2 text-control text-bad">
            The quote could not be read.
            <Button size="sm" variant="outline" onClick={() => void quote.refetch()}>
              Retry
            </Button>
          </p>
        )
      ) : data === undefined ? (
        <div className="flex flex-col gap-2" aria-busy="true">
          <Skeleton className="h-5 w-full" />
          <Skeleton className="h-5 w-4/5" />
          <Skeleton className="h-5 w-3/5" />
        </div>
      ) : (
        <dl className="flex flex-col gap-1.5">
          <QuoteRow label="Expected out" value={formatWqieCompact(BigInt(data.amountOutAtomic))} unit="WQIE" />
          <QuoteRow label="Minimum received" value={formatWqieCompact(BigInt(data.minOutAtomic))} unit="WQIE" />
          <QuoteRow label="Fee" value={percentFromBps(data.feeBps)} unit="percent" />
          <QuoteRow label="Price impact" value={percentFromBps(data.priceImpactBps)} unit="percent" />
        </dl>
      )}
      {data?.thinLiquidity === true ? (
        <p className="flex items-start gap-2 text-control text-ink">
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          Thin liquidity: this size moves the pool price noticeably.
        </p>
      ) : null}
      <p className="text-control text-ink-3">The output is WQIE, wrapped QIE. It goes to your wallet.</p>
      {note !== null ? <p className="text-control text-ink-3">{note}</p> : null}
    </section>
  );
}

function TransferFields(props: FieldsProps) {
  return (
    <>
      <TemplateField {...props} type="qusdc_transfer" configKey="to" errorLabel="The recipient" />
      <TemplateField {...props} type="qusdc_transfer" configKey="amount" errorLabel="The amount" />
      <FundsNote type="qusdc_transfer" />
    </>
  );
}

function QuoteFields(props: FieldsProps) {
  return (
    <>
      <FixedField type="qiedex_quote" hintKey="tokenIn" value="QUSDC" />
      <FixedField type="qiedex_quote" hintKey="tokenOut" value="WQIE" />
      <TemplateField {...props} type="qiedex_quote" configKey="amountIn" errorLabel="The amount" />
      <QuotePreview amountIn={textOf(props.config, "amountIn")} slippageBps={slippageBpsOf(undefined)} />
    </>
  );
}

function SwapFields(props: FieldsProps) {
  const { config, issues, commit } = props;
  const raw = config.slippageBps;
  const slippageText = typeof raw === "number" ? String(raw) : typeof raw === "string" ? raw : "";
  const slippageIssue = fieldLevelIssue(issues, "slippageBps");
  const hint = hintOf("qiedex_swap", "slippageBps");
  return (
    <>
      <FixedField type="qiedex_swap" hintKey="tokenIn" value="QUSDC" />
      <FixedField type="qiedex_swap" hintKey="tokenOut" value="WQIE" />
      <TemplateField {...props} type="qiedex_swap" configKey="amountIn" errorLabel="The amount" />
      <Field
        label={hint?.label ?? "Slippage (bps)"}
        hint={
          typeof raw === "number"
            ? `${percentFromBps(raw)} percent. The most you can set here is ${MAX_NODE_SLIPPAGE_BPS}.`
            : hint?.helper
        }
        error={
          slippageIssue === undefined ? undefined : `Use a whole number from 0 to ${MAX_NODE_SLIPPAGE_BPS}.`
        }
      >
        <Input
          mono
          inputMode="numeric"
          value={slippageText}
          placeholder={hint?.placeholder}
          onChange={(event) => commit(withValue(config, "slippageBps", numberFromText(event.target.value)))}
        />
      </Field>
      <QuotePreview amountIn={textOf(config, "amountIn")} slippageBps={slippageBpsOf(raw)} />
      <FundsNote type="qiedex_swap" />
    </>
  );
}

function QieIdFields(props: FieldsProps) {
  const hint = hintOf("qie_id", "trustScore");
  const labelId = useId();
  const helperId = useId();
  return (
    <>
      <TemplateField {...props} type="qie_id" configKey="name" errorLabel="The name" />
      <div className="flex items-start gap-3">
        <Switch checked={false} disabled aria-labelledby={labelId} aria-describedby={helperId} />
        <div className="flex min-w-0 flex-col">
          <span id={labelId} className="text-control font-semibold text-ink-2">
            {hint?.label ?? "Trust Score"}
          </span>
          <span id={helperId} className="text-control text-ink-3">
            {hint?.helper ?? "not available on QIE yet"}
          </span>
        </div>
      </div>
    </>
  );
}

const METHOD_OPTIONS = [
  { value: "GET", label: "GET" },
  { value: "POST", label: "POST" },
] as const;

function HeadersEditor({ config, commit }: Pick<FieldsProps, "config" | "commit">) {
  const [rows, setRows] = useState<KeyValueRow[]>(() => recordToRows(config.headers));
  const nextId = useRef(rows.length + 1);
  const hint = hintOf("api_request", "headers");

  function write(next: KeyValueRow[]) {
    setRows(next);
    commit({ ...config, headers: rowsToRecord(next) });
  }

  function patch(rowId: number, change: Partial<KeyValueRow>) {
    write(rows.map((row) => (row.id === rowId ? { ...row, ...change } : row)));
  }

  function add() {
    const id = nextId.current;
    nextId.current += 1;
    setRows([...rows, { id, key: "", value: "" }]);
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="text-control font-semibold">{hint?.label ?? "Headers"}</span>
      {rows.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {rows.map((row, index) => (
            <li key={row.id} className="flex items-start gap-1.5">
              <Input
                mono
                aria-label={`Header ${index + 1} name`}
                className="w-[96px] shrink-0"
                value={row.key}
                spellCheck={false}
                onChange={(event) => patch(row.id, { key: event.target.value })}
              />
              <Input
                mono
                aria-label={`Header ${index + 1} value`}
                className="min-w-0 flex-1"
                value={row.value}
                spellCheck={false}
                onChange={(event) => patch(row.id, { value: event.target.value })}
              />
              <Button
                variant="ghost"
                iconOnly
                aria-label={`Remove header ${index + 1}`}
                onClick={() => write(rows.filter((entry) => entry.id !== row.id))}
              >
                <X aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {hint?.helper !== undefined ? <p className="text-control text-ink-3">{hint.helper}</p> : null}
      <Button variant="outline" size="sm" className="self-start" leading={<Plus aria-hidden="true" />} onClick={add}>
        Add header
      </Button>
    </div>
  );
}

function ApiRequestFields(props: FieldsProps) {
  const { config, issues, commit } = props;
  const method = textOf(config, "method") || "GET";
  const responseType = textOf(config, "responseType") || "json";
  const timeoutRaw = config.timeoutMs;
  const timeoutText = typeof timeoutRaw === "number" ? String(timeoutRaw) : typeof timeoutRaw === "string" ? timeoutRaw : "";
  const timeoutIssue = fieldLevelIssue(issues, "timeoutMs");
  return (
    <>
      <Field label="Method">
        <SimpleSelect
          value={method}
          onValueChange={(value) => commit({ ...config, method: value })}
          options={METHOD_OPTIONS}
        />
      </Field>
      <TemplateField {...props} type="api_request" configKey="url" errorLabel="The URL" />
      <HeadersEditor config={config} commit={commit} />
      {method === "POST" ? (
        <TemplateField {...props} type="api_request" configKey="body" errorLabel="The body" multiline />
      ) : null}
      <Field label="Response type">
        <SimpleSelect
          value={responseType}
          onValueChange={(value) => commit({ ...config, responseType: value })}
          options={[
            { value: "json", label: "JSON" },
            { value: "text", label: "Text" },
          ]}
        />
      </Field>
      <Field
        label="Timeout (ms)"
        optional
        error={timeoutIssue === undefined ? undefined : "Use a whole number from 100 to 10000."}
      >
        <Input
          mono
          inputMode="numeric"
          placeholder="10000"
          value={timeoutText}
          onChange={(event) => commit(withValue(config, "timeoutMs", numberFromText(event.target.value)))}
        />
      </Field>
    </>
  );
}

function PaidCallFields(props: FieldsProps) {
  const { config, commit } = props;
  const method = textOf(config, "method") || "GET";
  return (
    <>
      <TemplateField {...props} type="x402_call" configKey="url" errorLabel="The URL" showHint={false} />
      <Field label="Method">
        <SimpleSelect
          value={method}
          onValueChange={(value) => commit({ ...config, method: value })}
          options={METHOD_OPTIONS}
        />
      </Field>
      {method === "POST" ? (
        <TemplateField {...props} type="x402_call" configKey="body" errorLabel="The body" multiline />
      ) : null}
      <TemplateField {...props} type="x402_call" configKey="maxAmount" errorLabel="The maximum" />
      <FundsNote type="x402_call" extra="Stock x402 servers are not payable." />
    </>
  );
}

function FallbackFields({ type }: { type: NodeType }) {
  return (
    <p className="text-control text-ink-2">
      {labelFor(type, {})} settings are not editable in Studio yet.
    </p>
  );
}

function fieldsFor(type: NodeType, props: FieldsProps) {
  switch (type) {
    case "trigger":
      return <TriggerFields {...props} />;
    case "qie_wallet":
      return <WalletFields {...props} />;
    case "condition":
      return <ConditionFields {...props} />;
    case "x402_payment":
      return <PaymentFields {...props} />;
    case "respond":
      return <RespondFields {...props} />;
    case "qusdc_transfer":
      return <TransferFields {...props} />;
    case "qiedex_quote":
      return <QuoteFields {...props} />;
    case "qiedex_swap":
      return <SwapFields {...props} />;
    case "qie_id":
      return <QieIdFields {...props} />;
    case "api_request":
      return <ApiRequestFields {...props} />;
    case "x402_call":
      return <PaidCallFields {...props} />;
    default:
      return <FallbackFields type={type} />;
  }
}

export type NodeEditorProps = {
  id: string;
  type: NodeType;
  config: Config;
  maxHeight?: number;
};

export function NodeEditor({ id, type, config, maxHeight }: NodeEditorProps) {
  const updateConfig = useBuilderStore((state) => state.updateConfig);
  const removeNodes = useBuilderStore((state) => state.removeNodes);
  const selectNode = useBuilderStore((state) => state.selectNode);
  const requestConnections = useStudioStore((state) => state.requestConnections);
  const problem = useStudioValidation().problemByNode.get(id);
  const Icon = NODE_ICONS[type];

  const issues = useMemo<readonly ConfigIssue[]>(() => {
    const parsed = parseNodeConfig(type, config);
    return parsed.ok ? [] : parsed.issues;
  }, [type, config]);

  function commit(next: Config) {
    updateConfig(id, next);
  }

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape") {
      event.stopPropagation();
      selectNode(null);
    }
  }

  return (
    <section
      aria-label={`${labelFor(type, config)} settings`}
      onKeyDown={onKeyDown}
      style={maxHeight === undefined ? undefined : { maxHeight }}
      className="nodrag nopan nowheel qas-popover scroll-region"
    >
      <header className="flex items-center gap-2">
        <Icon aria-hidden="true" className="size-4 shrink-0 text-ink-3" />
        <h2 className="min-w-0 flex-1 truncate font-serif text-[19px] font-normal leading-6 tracking-[-0.02em]">
          {labelFor(type, config)}
        </h2>
        <Button
          variant="ghost"
          iconOnly
          size="sm"
          aria-label="Delete this node"
          title="Delete this node"
          onClick={() => removeNodes([id])}
        >
          <Trash2 aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          iconOnly
          size="sm"
          aria-label="Close settings"
          title="Close"
          onClick={() => selectNode(null)}
        >
          <X aria-hidden="true" />
        </Button>
      </header>
      {problem !== undefined ? (
        <p className="flex items-start gap-2 rounded-field border border-bad/50 bg-bad-wash px-3 py-2 text-control text-ink">
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-bad" />
          <span className="min-w-0 flex-1">
            <span className="font-semibold">Problem.</span> {problem.message}
            {problem.code === "integration_not_connected" ? (
              <>
                {" "}
                <Button variant="link" onClick={requestConnections}>
                  Open Connections
                </Button>
              </>
            ) : null}
          </span>
        </p>
      ) : null}
      {fieldsFor(type, { id, config, issues, commit })}
    </section>
  );
}
