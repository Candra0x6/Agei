"use client";

import { useState } from "react";
import { type Address, formatQusdc, shortAddress } from "@/lib/contracts";
import { usePorts } from "@/lib/hooks";
import { generateAgentKey } from "@/lib/permissions/agent-key";
import type { PayerPrefill } from "@/lib/permissions/payer-link";
import {
  defaultPolicyValues,
  type PolicyFormErrors,
  type PolicyFormValues,
  validatePolicyForm,
  type ValidPolicyForm,
} from "@/lib/permissions/policy-form";
import { Banner } from "@/components/feedback/banner";
import { AddressLink } from "@/components/feedback/explorer-link";
import { CodeBlock } from "@/components/feedback/code-block";
import { KeyReveal } from "@/components/feedback/key-reveal";
import { Button } from "@/components/ui/button";
import { Stepper, type StepState } from "@/components/ui/stepper";
import { FlowDialog } from "./flow-dialog";
import { PolicyFields } from "./policy-fields";
import { PolicyReview } from "./policy-review";
import { WalletQueue, type WalletQueueStep } from "./wallet-queue";

type Stage = "key" | "limits" | "review" | "wallet" | "done";

const STAGES: readonly Stage[] = ["key", "limits", "review", "wallet", "done"];

const STEP_LABELS: { stage: Exclude<Stage, "done">; label: string }[] = [
  { stage: "key", label: "Agent key" },
  { stage: "limits", label: "Limits" },
  { stage: "review", label: "Review" },
  { stage: "wallet", label: "Wallet" },
];

export type CreateAgentDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  owner: Address;
  prefill: PayerPrefill | null;
  allowance: bigint;
  blockedReason: string | null;
};

type Reviewed = { value: ValidPolicyForm; nowMs: number; steps: WalletQueueStep[] };

type BodyProps = Omit<CreateAgentDialogProps, "open" | "onOpenChange"> & {
  onClose: () => void;
  onBusyChange: (busy: boolean) => void;
};

function CreateAgentBody({ owner, prefill, allowance, blockedReason, onClose, onBusyChange }: BodyProps) {
  const { chain } = usePorts();
  const [agent] = useState(generateAgentKey);
  const [stage, setStage] = useState<Stage>("key");
  const [stored, setStored] = useState(false);
  const [values, setValues] = useState<PolicyFormValues>(() => defaultPolicyValues(prefill));
  const [errors, setErrors] = useState<PolicyFormErrors>({});
  const [reviewed, setReviewed] = useState<Reviewed | null>(null);

  const stageIndex = STAGES.indexOf(stage);
  const stepperSteps = STEP_LABELS.map((item, index) => {
    const state: StepState = index < stageIndex ? "done" : index === stageIndex ? "current" : "todo";
    return { id: item.stage, label: item.label, state };
  });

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

  function review() {
    const nowMs = Date.now();
    const result = validatePolicyForm(values, { nowSeconds: Math.floor(nowMs / 1000) });
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    const { value } = result;
    const steps: WalletQueueStep[] = [
      {
        id: "policy",
        label: "Set agent permission",
        request: chain.buildSetPolicy({ delegate: agent.address, policy: value.policy, label: value.label }),
      },
      ...value.payees.map((payee) => ({
        id: `payee-${payee}`,
        label: `Allow ${shortAddress(payee)}`,
        request: chain.buildSetPayee({ delegate: agent.address, payee, allowed: true }),
      })),
    ];
    setReviewed({ value, nowMs, steps });
    setStage("review");
  }

  return (
    <div className="flex flex-col gap-5">
      {stage !== "done" ? (
        <Stepper aria-label="Create agent permission steps" orientation="horizontal" steps={stepperSteps} />
      ) : null}

      {stage === "key" ? (
        <div className="flex flex-col gap-4">
          <p className="text-body text-ink-2">
            This key lets an agent sign payments from your wallet, but only inside the limits you set next. It is
            created here in your browser. It is never sent to Studio, stored in this app or written to the chain.
          </p>
          <p className="flex flex-wrap items-center gap-2 text-control text-ink-2">
            Agent address <AddressLink address={agent.address} copy />
          </p>
          <KeyReveal
            secret={agent.privateKey}
            label="Agent private key"
            stored={stored}
            onStoredChange={setStored}
            storedLabel="I stored it somewhere safe"
            warning="This is the only time this key is shown. It exists only in this window. If you lose it, create a new agent permission."
          />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button disabled={!stored} onClick={() => setStage("limits")}>
              Continue
            </Button>
          </div>
        </div>
      ) : null}

      {stage === "limits" ? (
        <div className="flex flex-col gap-4">
          {prefill ? (
            <Banner tone="info" title="Prefilled from the payer link">
              {prefill.actionSlug} costs {formatQusdc(prefill.priceAtomic)} QUSDC per call and pays{" "}
              {shortAddress(prefill.payee)}. The starter limits below are small on purpose, so a runaway agent
              stops quickly.
            </Banner>
          ) : null}
          <PolicyFields values={values} errors={errors} onChange={patch} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setStage("key")}>
              Back
            </Button>
            <Button onClick={review}>Review</Button>
          </div>
        </div>
      ) : null}

      {stage === "review" && reviewed ? (
        <div className="flex flex-col gap-4">
          <PolicyReview
            agentAddress={agent.address}
            value={reviewed.value}
            allowance={allowance}
            nowMs={reviewed.nowMs}
            transactionCount={reviewed.steps.length}
          />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={() => setStage("limits")}>
              Back
            </Button>
            <Button onClick={() => setStage("wallet")}>Continue to wallet</Button>
          </div>
        </div>
      ) : null}

      {stage === "wallet" && reviewed ? (
        <WalletQueue
          steps={reviewed.steps}
          onBack={() => setStage("review")}
          onFinished={() => setStage("done")}
          onBusyChange={onBusyChange}
          startDisabledReason={blockedReason}
          finishLabel="Finish"
        />
      ) : null}

      {stage === "done" && reviewed ? (
        <div className="flex flex-col gap-4">
          <Banner tone="info" title="The agent can pay now">
            {reviewed.value.label} may spend up to {formatQusdc(reviewed.value.perCall)} QUSDC per call and{" "}
            {formatQusdc(reviewed.value.perPeriod)} QUSDC per period. Give it the key you stored and these values.
          </Banner>
          <CodeBlock
            label="Agent environment"
            code={[
              "AGENT_PRIVATE_KEY=<the key you just stored>",
              `AGENT_OWNER_ADDRESS=${owner}`,
            ].join("\n")}
            wrap
          />
          <p className="text-control text-ink-3">
            The key is not shown again and is gone from this window once you close it.
          </p>
          <div className="flex justify-end">
            <Button onClick={onClose}>Close</Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function CreateAgentDialog({
  open,
  onOpenChange,
  owner,
  prefill,
  allowance,
  blockedReason,
}: CreateAgentDialogProps) {
  const [busy, setBusy] = useState(false);
  function close() {
    setBusy(false);
    onOpenChange(false);
  }
  return (
    <FlowDialog
      open={open}
      onOpenChange={(next) => (next ? onOpenChange(true) : close())}
      title="Create agent permission"
      description="Make a key for your agent, set what it may spend, then confirm in your wallet."
      size="lg"
      locked={busy}
    >
      <CreateAgentBody
        owner={owner}
        prefill={prefill}
        allowance={allowance}
        blockedReason={blockedReason}
        onClose={close}
        onBusyChange={setBusy}
      />
    </FlowDialog>
  );
}
