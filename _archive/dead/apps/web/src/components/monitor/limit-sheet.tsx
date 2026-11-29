"use client";

import { type ReactNode, useEffect, useState } from "react";
import type { Address } from "@/lib/contracts";
import { useWallet } from "@/lib/hooks";
import { usePorts } from "@/lib/hooks/ports-context";
import { generateAgentKey } from "@/lib/permissions/agent-key";
import { EXPIRY_OPTIONS, formatDuration, PERIOD_OPTIONS } from "@/lib/permissions/format";
import {
  defaultPolicyValues,
  KEEP_EXPIRY,
  MAX_QUSDC_CAP,
  parseAmountInput,
  type PolicyFormErrors,
  type PolicyFormValues,
  suggestedLimits,
  validatePolicyForm,
  valuesFromPolicy,
} from "@/lib/permissions/policy-form";
import { toast } from "@/components/feedback/toast";
import { KeyReveal } from "@/components/feedback/key-reveal";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import {
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { formatAmountShort, periodNoun } from "./format";
import { pause } from "./pause";
import type { AgentModel } from "./monitor-model";
import { PillChoice, type PillOption } from "./pill-choice";
import { TxProgress } from "./tx-progress";
import { type TxStep, useTxFlow } from "./use-tx-flow";

export type LimitSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  agent: AgentModel | null;
  payTo: Address | null;
  price: bigint | null;
  allowance: bigint;
  committed: bigint;
};

type BodyProps = Omit<LimitSheetProps, "open" | "onOpenChange"> & {
  onClose: () => void;
  onLockChange: (locked: boolean) => void;
};

const PERIOD_LABELS: Record<number, string> = { 3600: "Hour", 86_400: "Day", 604_800: "Week" };
const EXPIRY_LABELS: Record<number, string> = { 3600: "1h", 86_400: "24h", 604_800: "7d", 2_592_000: "30d" };

function initialValues(agent: AgentModel | null, payTo: Address | null, price: bigint | null): PolicyFormValues {
  if (agent !== null) {
    const current = valuesFromPolicy(agent.view, Math.floor(Date.now() / 1000));
    return {
      ...current,
      perCall: formatAmountShort(agent.perCall),
      perPeriod: formatAmountShort(agent.periodLimit),
    };
  }
  const base = defaultPolicyValues(null);
  const suggested = price === null ? null : suggestedLimits(price);
  return {
    ...base,
    perCall: formatAmountShort(suggested?.perCall ?? 50_000n),
    perPeriod: formatAmountShort(suggested?.perPeriod ?? 200_000n),
    payees: payTo ?? "",
  };
}

function AmountInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div className="relative">
      <Input
        mono
        inputMode="decimal"
        autoComplete="off"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="pr-16"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[11px] uppercase text-ink-3"
      >
        QUSDC
      </span>
    </div>
  );
}

function SheetBody({ agent, payTo, price, allowance, committed, onClose, onLockChange }: BodyProps) {
  const { chain } = usePorts();
  const wallet = useWallet();
  const { flow, run, busy, wrongNetwork } = useTxFlow();
  const [created] = useState(() => (agent === null ? generateAgentKey() : null));
  const [values, setValues] = useState<PolicyFormValues>(() => initialValues(agent, payTo, price));
  const [errors, setErrors] = useState<PolicyFormErrors>({});
  const [stage, setStage] = useState<"form" | "key">("form");
  const [stored, setStored] = useState(false);
  const [stamped, setStamped] = useState(false);
  const delegate = agent?.delegate ?? created?.address;

  useEffect(() => {
    onLockChange(busy || stage === "key");
  }, [busy, stage, onLockChange]);

  useEffect(() => () => onLockChange(false), [onLockChange]);

  function patch(change: Partial<PolicyFormValues>) {
    setValues((current) => ({ ...current, ...change }));
    setErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(change)) {
        delete next[key as keyof PolicyFormValues];
      }
      return next;
    });
  }

  const typedPeriod = parseAmountInput(values.perPeriod);
  const needed = typedPeriod.ok ? committed + typedPeriod.value : null;
  const approveTo = needed !== null && needed > allowance ? (needed > MAX_QUSDC_CAP ? MAX_QUSDC_CAP : needed) : null;

  const currentPeriod = agent?.periodSeconds;
  const periodOptions: PillOption[] = PERIOD_OPTIONS.map((option) => ({
    value: String(option.seconds),
    label: PERIOD_LABELS[option.seconds] ?? formatDuration(option.seconds),
  }));
  if (currentPeriod !== undefined && !PERIOD_OPTIONS.some((option) => option.seconds === currentPeriod)) {
    periodOptions.push({ value: String(currentPeriod), label: formatDuration(currentPeriod) });
  }
  const canKeep = values.expirySeconds === KEEP_EXPIRY || (agent !== null && agent.status === "active");
  const expiryOptions: PillOption[] = EXPIRY_OPTIONS.map((option) => ({
    value: String(option.seconds),
    label: EXPIRY_LABELS[option.seconds] ?? formatDuration(option.seconds),
  }));
  if (canKeep) {
    expiryOptions.unshift({ value: KEEP_EXPIRY, label: "Keep" });
  }

  async function confirm() {
    if (delegate === undefined) {
      return;
    }
    const result = validatePolicyForm(values, {
      nowSeconds: Math.floor(Date.now() / 1000),
      keepExpiresAt: agent?.expiresAt,
      requireLabel: agent === null,
    });
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    const { value } = result;
    const target = committed + value.perPeriod;
    const steps: TxStep[] = [];
    if (target > allowance) {
      steps.push({
        id: "approve",
        label: "Approve",
        request: chain.buildApprove({ amount: target > MAX_QUSDC_CAP ? MAX_QUSDC_CAP : target }),
      });
    }
    steps.push({
      id: "policy",
      label: agent === null ? "Create" : "Save",
      request: chain.buildSetPolicy({ delegate, policy: value.policy, label: value.label }),
    });
    if (agent === null) {
      for (const payee of value.payees) {
        steps.push({
          id: `payee-${payee}`,
          label: "Payee",
          request: chain.buildSetPayee({ delegate, payee, allowed: true }),
        });
      }
    }
    const ok = await run(steps);
    if (!ok) {
      return;
    }
    if (agent === null) {
      setStage("key");
      return;
    }
    setStamped(true);
    await pause(900);
    toast.success("Limit saved");
    onClose();
  }

  async function switchNetwork() {
    try {
      await wallet.switchChain();
    } catch {
      toast.error("Network switch declined");
    }
  }

  const title = agent?.label ?? "New agent";
  const address = delegate ?? "";
  let footer: ReactNode;
  if (stage === "key") {
    footer = (
      <Button dot disabled={!stored} onClick={onClose}>
        Done
      </Button>
    );
  } else {
    footer = (
      <>
        <Button variant="outline" disabled={busy} onClick={onClose}>
          Cancel
        </Button>
        {wrongNetwork ? (
          <Button dot onClick={() => void switchNetwork()}>
            Switch network
          </Button>
        ) : (
          <Button dot loading={busy} loadingLabel="Working" disabled={stamped} onClick={() => void confirm()}>
            {flow.status === "failed" ? "Try again" : "Confirm"}
          </Button>
        )}
      </>
    );
  }

  return (
    <>
      {stamped || stage === "key" ? (
        <span aria-hidden="true" data-stamp className="paper-seal" style={{ right: 24, top: 18 }} />
      ) : null}
      <DrawerHeader>
        <DrawerTitle>{title}</DrawerTitle>
        <DrawerDescription className="flex items-center gap-1 font-mono text-[12px] tracking-normal text-ink-3">
          <span className="min-w-0 truncate">{address}</span>
          {address !== "" ? <CopyButton value={address} label="Copy address" /> : null}
        </DrawerDescription>
      </DrawerHeader>
      <DrawerBody>
        {stage === "key" && created ? (
          <KeyReveal
            secret={created.privateKey}
            label="Agent key"
            stored={stored}
            onStoredChange={setStored}
            storedLabel="Stored safely"
          />
        ) : (
          <>
            {agent === null ? (
              <Field label="Name" error={errors.label}>
                <Input
                  value={values.label}
                  maxLength={40}
                  autoComplete="off"
                  disabled={busy}
                  onChange={(event) => patch({ label: event.target.value })}
                />
              </Field>
            ) : null}
            <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
              <Field label="Per call" error={errors.perCall}>
                <AmountInput value={values.perCall} onChange={(next) => patch({ perCall: next })} />
              </Field>
              <Field label={`Per ${periodNoun(Number(values.periodSeconds))}`} error={errors.perPeriod}>
                <AmountInput value={values.perPeriod} onChange={(next) => patch({ perPeriod: next })} />
              </Field>
            </div>
            <PillChoice
              label="Period"
              options={periodOptions}
              value={values.periodSeconds}
              onChange={(next) => patch({ periodSeconds: next })}
              disabled={busy}
            />
            <PillChoice
              label="Expires"
              options={expiryOptions}
              value={values.expirySeconds}
              onChange={(next) => patch({ expirySeconds: next })}
              disabled={busy}
            />
            <div className="flex items-center justify-between gap-3 rounded-field border border-hairline bg-surface px-3.5 py-2.5">
              <span className="mono-label">Allowance</span>
              <span className="font-mono text-[12.5px] tracking-normal text-ink">
                {approveTo === null ? (
                  <>{formatAmountShort(allowance)} QUSDC</>
                ) : (
                  <>
                    {formatAmountShort(allowance)} <span aria-hidden="true">→</span>
                    <span className="sr-only"> raised to </span> {formatAmountShort(approveTo)} QUSDC
                  </>
                )}
              </span>
            </div>
            <TxProgress flow={flow} />
          </>
        )}
      </DrawerBody>
      <DrawerFooter>{footer}</DrawerFooter>
    </>
  );
}

export function LimitSheet({ open, onOpenChange, ...body }: LimitSheetProps) {
  const [locked, setLocked] = useState(false);
  return (
    <Drawer
      open={open}
      onOpenChange={(next) => {
        if (!next && locked) {
          return;
        }
        onOpenChange(next);
      }}
    >
      <DrawerContent
        width="md"
        hideClose={locked}
        onInteractOutside={(event) => {
          if (locked) {
            event.preventDefault();
          }
        }}
        onEscapeKeyDown={(event) => {
          if (locked) {
            event.preventDefault();
          }
        }}
      >
        <SheetBody {...body} onClose={() => onOpenChange(false)} onLockChange={setLocked} />
      </DrawerContent>
    </Drawer>
  );
}
