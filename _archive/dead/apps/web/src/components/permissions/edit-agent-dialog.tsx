"use client";

import { useState } from "react";
import { formatQusdc, type PolicyView, shortAddress } from "@/lib/contracts";
import { usePorts } from "@/lib/hooks";
import {
  diffPayees,
  type PolicyFormErrors,
  type PolicyFormValues,
  policyHasChanges,
  validatePolicyForm,
  type ValidPolicyForm,
  valuesFromPolicy,
} from "@/lib/permissions/policy-form";
import { Banner } from "@/components/feedback/banner";
import { Button } from "@/components/ui/button";
import { FlowDialog } from "./flow-dialog";
import { PolicyFields } from "./policy-fields";
import { PolicyReview } from "./policy-review";
import { WalletQueue, type WalletQueueStep } from "./wallet-queue";

type Stage = "limits" | "review" | "wallet" | "done";

export type EditAgentDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  policy: PolicyView;
  allowance: bigint;
  blockedReason: string | null;
};

type Reviewed = { value: ValidPolicyForm; nowMs: number; steps: WalletQueueStep[] };

type BodyProps = Omit<EditAgentDialogProps, "open" | "onOpenChange"> & {
  onClose: () => void;
  onBusyChange: (busy: boolean) => void;
};

function EditAgentBody({ policy, allowance, blockedReason, onClose, onBusyChange }: BodyProps) {
  const { chain } = usePorts();
  const [stage, setStage] = useState<Stage>("limits");
  const [values, setValues] = useState<PolicyFormValues>(() =>
    valuesFromPolicy(policy, Math.floor(Date.now() / 1000)),
  );
  const [errors, setErrors] = useState<PolicyFormErrors>({});
  const [unchanged, setUnchanged] = useState(false);
  const [reviewed, setReviewed] = useState<Reviewed | null>(null);

  const expired = policy.status === "expired";

  function patch(change: Partial<PolicyFormValues>) {
    setValues((current) => ({ ...current, ...change }));
    setErrors({});
    setUnchanged(false);
  }

  function review() {
    const nowMs = Date.now();
    const nowSeconds = Math.floor(nowMs / 1000);
    const result = validatePolicyForm(values, {
      nowSeconds,
      keepExpiresAt: policy.policy.expiresAt,
      requireLabel: false,
    });
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    const value: ValidPolicyForm = { ...result.value, label: policy.label };
    if (!policyHasChanges(policy, value)) {
      setUnchanged(true);
      return;
    }
    const { add, remove } = diffPayees(policy.payees, value.payees);
    const steps: WalletQueueStep[] = [
      {
        id: "policy",
        label: "Update limits",
        request: chain.buildSetPolicy({ delegate: policy.delegate, policy: value.policy, label: policy.label }),
      },
      ...add.map((payee) => ({
        id: `add-${payee}`,
        label: `Allow ${shortAddress(payee)}`,
        request: chain.buildSetPayee({ delegate: policy.delegate, payee, allowed: true }),
      })),
      ...remove.map((payee) => ({
        id: `remove-${payee}`,
        label: `Remove ${shortAddress(payee)}`,
        request: chain.buildSetPayee({ delegate: policy.delegate, payee, allowed: false }),
      })),
    ];
    setReviewed({ value, nowMs, steps });
    setStage("review");
  }

  return (
    <div className="flex flex-col gap-5">
      {stage === "limits" ? (
        <div className="flex flex-col gap-4">
          <Banner tone="info" title="What changing limits does">
            What this agent already spent in the current period stays counted. New limits apply to its next call.
            {expired ? " This permission has expired, so choose a new expiry to bring it back." : ""}
          </Banner>
          <PolicyFields
            values={values}
            errors={errors}
            onChange={patch}
            labelLocked
            canKeepExpiry={!expired}
            currentPeriodSeconds={policy.policy.periodSeconds}
          />
          {unchanged ? (
            <Banner tone="warning" title="Nothing is different yet">
              These values match the current permission ({formatQusdc(policy.policy.perTxLimit)} per call,{" "}
              {formatQusdc(policy.policy.periodLimit)} per period). Change something to continue.
            </Banner>
          ) : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={review}>Review</Button>
          </div>
        </div>
      ) : null}

      {stage === "review" && reviewed ? (
        <div className="flex flex-col gap-4">
          <PolicyReview
            agentAddress={policy.delegate}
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

      {stage === "done" ? (
        <div className="flex flex-col gap-4">
          <Banner tone="info" title="Limits updated">
            {policy.label} now follows the new limits. The agent list refreshes in a moment.
          </Banner>
          <div className="flex justify-end">
            <Button onClick={onClose}>Close</Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function EditAgentDialog({ open, onOpenChange, policy, allowance, blockedReason }: EditAgentDialogProps) {
  const [busy, setBusy] = useState(false);
  function close() {
    setBusy(false);
    onOpenChange(false);
  }
  return (
    <FlowDialog
      open={open}
      onOpenChange={(next) => (next ? onOpenChange(true) : close())}
      title={`Edit limits for ${policy.label}`}
      description="Change what this agent may spend, then confirm in your wallet."
      size="lg"
      locked={busy}
    >
      <EditAgentBody
        policy={policy}
        allowance={allowance}
        blockedReason={blockedReason}
        onClose={close}
        onBusyChange={setBusy}
      />
    </FlowDialog>
  );
}
