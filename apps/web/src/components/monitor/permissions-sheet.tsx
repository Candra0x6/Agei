"use client";

import { type ReactNode, useEffect, useMemo, useState } from "react";
import {
  type ActionSummary,
  type Address,
  type Agent,
  describeError,
  type DescribedError,
  type TxSummary,
} from "@/lib/contracts";
import { useWallet } from "@/lib/hooks";
import { usePorts } from "@/lib/hooks/ports-context";
import {
  committedLimit,
  type GrantFormErrors,
  type GrantFormField,
  type GrantFormValues,
  grantChanges,
  grantReview,
  KEEP_EXPIRY,
  MAX_LABEL_LENGTH,
  validateGrantForm,
  type ValidGrantForm,
  valuesFromAgent,
} from "@/lib/permissions/grant-form";
import { buildGrantSteps, grantRemovals } from "@/lib/permissions/grant-steps";
import { useAllowance, useBalances, usePatchAgent } from "@/lib/queries";
import { Banner } from "@/components/feedback/banner";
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
import { type AllowanceView, GrantFields } from "./grant-fields";
import { GrantReview } from "./grant-review";
import { KeyStage } from "./key-stage";
import { pause } from "./pause";
import { useAgentSecrets } from "./use-agent-secrets";

export type PermissionsSheetProps = {
  agent: Agent | null;
  onOpenChange: (open: boolean) => void;
  owner: Address;
  agents: readonly Agent[];
  actions: readonly ActionSummary[];
  knownActions: readonly ActionSummary[];
};

type Stage = "edit" | "review" | "sign" | "key";
type Review = { valid: ValidGrantForm; summary: TxSummary; onChain: boolean; offChain: boolean };

type BodyProps = Omit<PermissionsSheetProps, "agent" | "onOpenChange"> & {
  agent: Agent;
  onClose: () => void;
  onLockChange: (locked: boolean) => void;
};

function SheetBody({ agent, owner, agents, actions, knownActions, onClose, onLockChange }: BodyProps) {
  const { chain } = usePorts();
  const wallet = useWallet();
  const secrets = useAgentSecrets();
  const patchAgent = usePatchAgent();
  const allowance = useAllowance(owner);
  const balances = useBalances(owner);
  const finishing = agent.status === "pending_chain";
  const [values, setValues] = useState<GrantFormValues>(() => valuesFromAgent(agent, Math.floor(Date.now() / 1000)));
  const [errors, setErrors] = useState<GrantFormErrors>({});
  const [stage, setStage] = useState<Stage>("edit");
  const [review, setReview] = useState<Review | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [txBusy, setTxBusy] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [failure, setFailure] = useState<DescribedError | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [stored, setStored] = useState(false);
  const [stamped, setStamped] = useState(false);
  const [approveOpen, setApproveOpen] = useState(false);

  const locked = saving || txBusy || finalizing || (stage === "key" && !stored);

  useEffect(() => {
    onLockChange(locked);
  }, [locked, onLockChange]);

  useEffect(() => () => onLockChange(false), [onLockChange]);

  const choices = useMemo(() => {
    const ids = new Set(actions.map((action) => action.id));
    const extra = knownActions.filter((action) => agent.allowedActionIds.includes(action.id) && !ids.has(action.id));
    return [...actions, ...extra];
  }, [actions, knownActions, agent.allowedActionIds]);
  const actionNames = useMemo(() => new Map(knownActions.map((action): [string, string] => [action.id, action.name])), [knownActions]);

  const previous = useMemo(
    () => (finishing ? null : { recipients: agent.grant.recipients, assetsOut: agent.grant.assetsOut }),
    [finishing, agent.grant.recipients, agent.grant.assetsOut],
  );

  const steps = useMemo(
    () =>
      review === null
        ? []
        : buildGrantSteps(chain, {
            delegate: agent.delegateAddress,
            label: review.valid.label,
            grant: review.valid.grant,
            previous,
          }),
    [chain, agent.delegateAddress, review, previous],
  );

  function patch(change: Partial<GrantFormValues>) {
    setValues((current) => ({ ...current, ...change }));
    setNotice(null);
    setErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(change) as GrantFormField[]) {
        delete next[key];
      }
      return next;
    });
  }

  function reviewChanges() {
    const nowSeconds = Math.floor(Date.now() / 1000);
    const result = validateGrantForm(values, {
      nowSeconds,
      keepExpiresAt: agent.grant.expiresAt,
    });
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    const changes = grantChanges(agent, result.value);
    const onChain = finishing || changes.onChain;
    if (!onChain && !changes.offChain) {
      setNotice("Nothing has changed yet.");
      return;
    }
    setErrors({});
    setNotice(null);
    setReview({
      valid: result.value,
      summary: grantReview(result.value, { nowSeconds, actionNames }),
      onChain,
      offChain: changes.offChain,
    });
    setStage("review");
  }

  async function applyOffChain(valid: ValidGrantForm) {
    if (valid.label !== agent.label || valid.allowedActionIds.join() !== agent.allowedActionIds.join()) {
      await patchAgent.mutateAsync({ id: agent.id, label: valid.label, allowedActionIds: valid.allowedActionIds });
    }
  }

  async function saveOffChain() {
    if (review === null) {
      return;
    }
    setSaving(true);
    setFailure(null);
    try {
      await applyOffChain(review.valid);
      toast.success("Agent updated");
      setSaving(false);
      onClose();
    } catch (error) {
      setFailure(describeError(error));
      setSaving(false);
    }
  }

  async function finish() {
    if (review === null) {
      return;
    }
    setFinalizing(true);
    try {
      await applyOffChain(review.valid);
    } catch (error) {
      const described = describeError(error);
      toast.error(described.title, { description: described.message });
    }
    try {
      await secrets.sync(agent.id);
    } catch {
      toast.error("Signed, but the agent has not refreshed yet", {
        description: "The permission is on QIE. The agent card updates in a moment.",
      });
    }
    if (finishing && agent.delegateMode === "managed") {
      try {
        const fresh = await secrets.regenerate(agent.id);
        setFinalizing(false);
        if (fresh.key !== null) {
          setSecret(fresh.key);
          setStage("key");
          return;
        }
      } catch (error) {
        const described = describeError(error);
        toast.error(described.title, { description: described.message });
      }
    }
    setStamped(true);
    await pause(900);
    setFinalizing(false);
    toast.success(finishing ? "Permissions are active" : "Permissions updated");
    onClose();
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
    committed: committedLimit(agents, agent.id),
    onApproveMore: () => setApproveOpen(true),
  };
  const allowanceReady = allowance.data !== undefined && allowance.data > 0n;
  const removals = review === null ? 0 : (() => {
    const found = grantRemovals(review.valid.grant, previous);
    return found.recipients.length + found.assetsOut.length;
  })();

  let title = agent.label;
  let description: ReactNode = finishing
    ? "Finish setup: sign the permission to turn this agent on."
    : "Change what this agent may do. You sign the new limits in your wallet.";
  let body: ReactNode;
  let footer: ReactNode = null;

  if (stage === "sign" && review !== null) {
    title = "Sign in your wallet";
    description = `Your wallet confirms the new permission for ${review.valid.label}.`;
    body = (
      <WalletQueue
        steps={steps}
        onFinished={() => void finish()}
        onBack={() => setStage("review")}
        finishLabel={finishing && agent.delegateMode === "managed" ? "Show a new key" : "Done"}
        startDisabledReason={wallet.wrongNetwork ? "Your wallet is not on QIE. Switch network first." : null}
        onBusyChange={setTxBusy}
      />
    );
  } else if (stage === "key" && secret !== null) {
    title = agent.label;
    description = "The permission is active. Copy the new key now.";
    body = <KeyStage secret={secret} owner={owner} url={agent.mcpUrl} stored={stored} onStoredChange={setStored} />;
    footer = (
      <Button dot disabled={!stored} onClick={onClose}>
        Done
      </Button>
    );
  } else if (stage === "review" && review !== null) {
    description = "Review before you sign.";
    body = (
      <GrantReview
        summary={review.summary}
        values={values}
        allowance={allowanceView}
        extraTransactions={removals}
        failure={failure}
      />
    );
    footer = (
      <>
        <Button variant="outline" disabled={saving} onClick={() => setStage("edit")}>
          Back
        </Button>
        {review.onChain ? (
          wallet.wrongNetwork ? (
            <Button dot onClick={() => void switchNetwork()}>
              Switch network
            </Button>
          ) : (
            <Button dot disabled={!allowanceReady} onClick={() => setStage("sign")}>
              Continue to wallet
            </Button>
          )
        ) : (
          <Button dot loading={saving} loadingLabel="Saving" onClick={() => void saveOffChain()}>
            Save
          </Button>
        )}
      </>
    );
  } else {
    body = (
      <div className="flex flex-col gap-6">
        <Field label="Name" error={errors.label}>
          <Input
            value={values.label}
            maxLength={MAX_LABEL_LENGTH}
            autoComplete="off"
            onChange={(event) => patch({ label: event.target.value })}
          />
        </Field>
        <GrantFields
          values={values}
          errors={errors}
          onChange={patch}
          actions={choices}
          disabled={false}
          keepExpiry={values.expirySeconds === KEEP_EXPIRY || agent.status === "active"}
          currentPeriodSeconds={agent.grant.periodSeconds}
          allowance={allowanceView}
        />
        {notice === null ? null : <Banner tone="info">{notice}</Banner>}
      </div>
    );
    footer = (
      <>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={reviewChanges}>Review</Button>
      </>
    );
  }

  return (
    <>
      {stamped || stage === "key" ? (
        <span aria-hidden="true" data-stamp className="paper-seal" style={{ right: 60, top: 18 }} />
      ) : null}
      <DrawerHeader>
        <DrawerTitle>{title}</DrawerTitle>
        <DrawerDescription>{description}</DrawerDescription>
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

export function PermissionsSheet({ agent, onOpenChange, ...body }: PermissionsSheetProps) {
  const [locked, setLocked] = useState(false);
  return (
    <Drawer
      open={agent !== null}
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
        {agent === null ? null : (
          <SheetBody key={agent.id} {...body} agent={agent} onClose={() => onOpenChange(false)} onLockChange={setLocked} />
        )}
      </DrawerContent>
    </Drawer>
  );
}
