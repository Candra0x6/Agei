"use client";

import { type ReactNode, useEffect, useMemo, useState } from "react";
import {
  type ActionSummary,
  type Address,
  type Agent,
  type AgentSecret,
  describeError,
  type DescribedError,
  type TxSummary,
} from "@/lib/contracts";
import { useWallet } from "@/lib/hooks";
import { usePorts } from "@/lib/hooks/ports-context";
import {
  committedLimit,
  defaultGrantValues,
  type GrantFormErrors,
  type GrantFormField,
  type GrantFormValues,
  grantReview,
  MAX_LABEL_LENGTH,
  validateGrantForm,
  type ValidGrantForm,
} from "@/lib/permissions/grant-form";
import { buildGrantSteps } from "@/lib/permissions/grant-steps";
import { useAllowance, useBalances } from "@/lib/queries";
import { toast } from "@/components/feedback/toast";
import { WalletQueue } from "@/components/permissions/wallet-queue";
import { ApproveAllowanceDialog } from "@/components/shared/approve-allowance-dialog";
import { Button } from "@/components/ui/button";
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
import { cn } from "@/lib/utils/cn";
import { type AllowanceView, GrantFields } from "./grant-fields";
import { GrantReview } from "./grant-review";
import { KeyStage } from "./key-stage";
import { PillChoice } from "./pill-choice";
import { useAgentSecrets } from "./use-agent-secrets";

export type CreateAgentSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  owner: Address;
  agents: readonly Agent[];
  actions: readonly ActionSummary[];
};

type Stage = "form" | "sign" | "key" | "done";
type Step = 1 | 2 | 3;
type Review = { valid: ValidGrantForm; summary: TxSummary };

const STEP_FIELDS: Record<Step, readonly GrantFormField[]> = {
  1: ["label", "externalDelegate"],
  2: ["allowedActionIds", "templates", "perCall", "perPeriod", "periodSeconds", "expirySeconds", "recipients", "assetsOut", "slippagePercent"],
  3: [],
};

const STEP_TITLES: Record<Step, string> = { 1: "Agent", 2: "Permissions", 3: "Review" };

const MODE_OPTIONS = [
  { value: "managed", label: "Managed key" },
  { value: "external", label: "I bring my own key" },
] as const;

function StepMarks({ step }: { step: Step }) {
  return (
    <ol aria-label="Steps" className="m-0 flex list-none items-center gap-1.5 p-0">
      {([1, 2, 3] as const).map((item) => (
        <li
          key={item}
          aria-current={item === step ? "step" : undefined}
          className={cn(
            "h-1.5 w-8 rounded-pill border",
            item <= step ? "border-ink bg-ink" : "border-dashed border-hairline-strong bg-transparent",
          )}
        >
          <span className="sr-only">
            Step {item}, {STEP_TITLES[item]}
          </span>
        </li>
      ))}
    </ol>
  );
}

function SheetBody({
  owner,
  agents,
  actions,
  onClose,
  onLockChange,
}: Omit<CreateAgentSheetProps, "open" | "onOpenChange"> & { onClose: () => void; onLockChange: (locked: boolean) => void }) {
  const { chain } = usePorts();
  const wallet = useWallet();
  const secrets = useAgentSecrets();
  const allowance = useAllowance(owner);
  const balances = useBalances(owner);
  const [values, setValues] = useState<GrantFormValues>(() => defaultGrantValues(actions.map((action) => action.id)));
  const [errors, setErrors] = useState<GrantFormErrors>({});
  const [step, setStep] = useState<Step>(1);
  const [stage, setStage] = useState<Stage>("form");
  const [review, setReview] = useState<Review | null>(null);
  const [created, setCreated] = useState<AgentSecret | null>(null);
  const [creating, setCreating] = useState(false);
  const [txBusy, setTxBusy] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [failure, setFailure] = useState<DescribedError | null>(null);
  const [stored, setStored] = useState(false);
  const [approveOpen, setApproveOpen] = useState(false);

  const locked = creating || txBusy || finishing || (stage === "key" && !stored);

  useEffect(() => {
    onLockChange(locked);
  }, [locked, onLockChange]);

  useEffect(() => () => onLockChange(false), [onLockChange]);

  const actionNames = useMemo(() => new Map(actions.map((action): [string, string] => [action.id, action.name])), [actions]);

  const steps = useMemo(
    () =>
      created === null || review === null
        ? []
        : buildGrantSteps(chain, {
            delegate: created.agent.delegateAddress,
            label: review.valid.label,
            grant: review.valid.grant,
            previous: null,
          }),
    [chain, created, review],
  );

  function patch(change: Partial<GrantFormValues>) {
    setValues((current) => ({ ...current, ...change }));
    setErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(change) as GrantFormField[]) {
        delete next[key];
      }
      return next;
    });
  }

  function validate(): { valid: ValidGrantForm | null; errors: GrantFormErrors; nowSeconds: number } {
    const nowSeconds = Math.floor(Date.now() / 1000);
    const result = validateGrantForm(values, { nowSeconds });
    return result.ok ? { valid: result.value, errors: {}, nowSeconds } : { valid: null, errors: result.errors, nowSeconds };
  }

  function next() {
    const result = validate();
    if (step === 1) {
      const own = STEP_FIELDS[1].filter((field) => result.errors[field] !== undefined);
      if (own.length > 0) {
        setErrors(result.errors);
        return;
      }
      setErrors({});
      setStep(2);
      return;
    }
    if (result.valid === null) {
      setErrors(result.errors);
      if (STEP_FIELDS[1].some((field) => result.errors[field] !== undefined)) {
        setStep(1);
      }
      return;
    }
    setErrors({});
    setReview({
      valid: result.valid,
      summary: grantReview(result.valid, { nowSeconds: result.nowSeconds, actionNames }),
    });
    setStep(3);
  }

  function back() {
    setStep((current) => (current === 3 ? 2 : 1));
  }

  async function proceed() {
    if (review === null) {
      return;
    }
    setFailure(null);
    if (created === null) {
      setCreating(true);
      try {
        const secret = await secrets.create({
          label: review.valid.label,
          delegateMode: review.valid.mode,
          allowedActionIds: review.valid.allowedActionIds,
          grant: review.valid.grant,
          externalDelegate: review.valid.externalDelegate ?? undefined,
        });
        setCreated(secret);
      } catch (error) {
        setFailure(describeError(error));
        setCreating(false);
        return;
      }
      setCreating(false);
    }
    setStage("sign");
  }

  async function finish() {
    if (created === null) {
      return;
    }
    setFinishing(true);
    try {
      await secrets.sync(created.agent.id);
    } catch {
      toast.error("Signed, but the agent has not refreshed yet", {
        description: "The permission is on QIE. The agent card updates in a moment.",
      });
    }
    setFinishing(false);
    setStage(created.key === null ? "done" : "key");
  }

  async function switchNetwork() {
    try {
      await wallet.switchChain();
    } catch {
      toast.error("Network switch declined");
    }
  }

  const allowanceView: AllowanceView = {
    allowance: allowance.data,
    committed: committedLimit(agents, null),
    onApproveMore: () => setApproveOpen(true),
  };
  const allowanceReady = allowance.data !== undefined && allowance.data > 0n;
  const failedKeys = (Object.keys(errors) as GrantFormField[]).length;

  let title = "Add agent";
  let description: ReactNode = `Step ${step} of 3: ${STEP_TITLES[step]}`;
  let body: ReactNode;
  let footer: ReactNode = null;

  if (stage === "sign" && created !== null && review !== null) {
    title = "Sign in your wallet";
    description = `Your wallet confirms the permission for ${review.valid.label}.`;
    body = (
      <WalletQueue
        steps={steps}
        onFinished={() => void finish()}
        onBack={() => setStage("form")}
        finishLabel={created.key === null ? "Done" : "Show my key"}
        startDisabledReason={wallet.wrongNetwork ? "Your wallet is not on QIE. Switch network first." : null}
        onBusyChange={setTxBusy}
      />
    );
  } else if (stage === "key" && created !== null && created.key !== null) {
    title = created.agent.label;
    description = "The permission is active. Copy the key now.";
    body = <KeyStage secret={created.key} owner={owner} url={created.agent.mcpUrl} stored={stored} onStoredChange={setStored} />;
    footer = (
      <Button dot disabled={!stored} onClick={onClose}>
        Done
      </Button>
    );
  } else if (stage === "done" && created !== null) {
    title = created.agent.label;
    description = "The permission is active.";
    body = (
      <p className="text-body text-ink-2">
        {created.agent.label} signs with the key you brought, so there is no MCP key to copy. It can now act inside the
        limits you set.
      </p>
    );
    footer = (
      <Button dot onClick={onClose}>
        Done
      </Button>
    );
  } else {
    if (step === 1) {
      body = (
        <div className="flex flex-col gap-5">
          <Field label="Name" error={errors.label} hint="Shown on the agent card and in the feed.">
            <Input
              value={values.label}
              maxLength={MAX_LABEL_LENGTH}
              autoComplete="off"
              placeholder="Treasury bot"
              onChange={(event) => patch({ label: event.target.value })}
            />
          </Field>
          <div className="flex flex-col gap-3">
            <PillChoice
              label="How does the agent sign?"
              options={MODE_OPTIONS}
              value={values.mode}
              onChange={(next) => patch({ mode: next === "external" ? "external" : "managed" })}
            />
            {values.mode === "managed" ? (
              <p className="text-control text-ink-2">
                For MCP agents such as Claude Code. Agei creates a key for the agent and shows it once. The key holds no
                funds: your QUSDC stays in your wallet.
              </p>
            ) : (
              <Field
                label="Address of your agent's key"
                error={errors.externalDelegate}
                hint="Run agent-cli address and paste the address it prints. Your agent keeps its own private key."
              >
                <Input
                  mono
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="0x…"
                  value={values.externalDelegate}
                  onChange={(event) => patch({ externalDelegate: event.target.value })}
                />
              </Field>
            )}
          </div>
        </div>
      );
      footer = (
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={next}>Next</Button>
        </>
      );
    } else if (step === 2) {
      body = (
        <GrantFields
          values={values}
          errors={errors}
          onChange={patch}
          actions={actions}
          disabled={false}
          keepExpiry={false}
          allowance={allowanceView}
        />
      );
      footer = (
        <>
          {failedKeys > 0 ? (
            <p role="alert" className="mr-auto text-control font-medium text-bad">
              Fix the highlighted fields to continue.
            </p>
          ) : null}
          <Button variant="outline" onClick={back}>
            Back
          </Button>
          <Button onClick={next}>Review</Button>
        </>
      );
    } else {
      body = review === null ? null : (
        <GrantReview
          summary={review.summary}
          values={values}
          allowance={allowanceView}
          extraTransactions={0}
          failure={failure}
        />
      );
      footer = (
        <>
          {created === null ? (
            <Button variant="outline" disabled={creating} onClick={back}>
              Back
            </Button>
          ) : null}
          {wallet.wrongNetwork ? (
            <Button dot onClick={() => void switchNetwork()}>
              Switch network
            </Button>
          ) : (
            <Button
              dot
              loading={creating}
              loadingLabel="Preparing"
              disabled={!allowanceReady}
              onClick={() => void proceed()}
            >
              Continue to wallet
            </Button>
          )}
        </>
      );
    }
  }

  const showSeal = stage === "key" || stage === "done";

  return (
    <>
      {showSeal ? <span aria-hidden="true" data-stamp className="paper-seal" style={{ right: 60, top: 18 }} /> : null}
      <DrawerHeader>
        <DrawerTitle>{title}</DrawerTitle>
        <DrawerDescription>{description}</DrawerDescription>
        {stage === "form" ? <StepMarks step={step} /> : null}
      </DrawerHeader>
      <DrawerBody>{body}</DrawerBody>
      {footer === null ? null : <DrawerFooter>{footer}</DrawerFooter>}
      <ApproveAllowanceDialog
        open={approveOpen}
        onOpenChange={setApproveOpen}
        currentAllowanceAtomic={allowance.data}
        balanceAtomic={balances.data?.QUSDC}
      />
    </>
  );
}

export function CreateAgentSheet({ open, onOpenChange, ...body }: CreateAgentSheetProps) {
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
        width="lg"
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
        {open ? <SheetBody {...body} onClose={() => onOpenChange(false)} onLockChange={setLocked} /> : null}
      </DrawerContent>
    </Drawer>
  );
}
