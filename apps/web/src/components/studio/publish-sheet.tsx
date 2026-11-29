"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Check, OctagonAlert } from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { CodeBlock } from "@/components/feedback/code-block";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { agentCliCommand, claudeCodeCommand, KEY_PLACEHOLDER } from "@/lib/builder/publish-snippets";
import { describeRequirements, requirementsOfGraph } from "@/lib/builder/requirements";
import { buildRunInput, sampleRunValues, triggerInputsOf } from "@/lib/builder/run-input";
import { serverProblemsOf } from "@/lib/builder/server-problems";
import {
  type ActionRequirements,
  type ActionVersion,
  CHAIN,
  describeError,
  formatQusdcCompact,
  nodesOfType,
  PortError,
  shortAddress,
  tryParseQusdc,
} from "@/lib/contracts";
import { usePorts } from "@/lib/hooks";
import { queryKeys } from "@/lib/queries/keys";
import { cn } from "@/lib/utils/cn";
import { useBuilderStore } from "@/stores/builder";
import { Seal } from "./seal";
import { useStudioStore } from "./studio-store";
import { useStudioController } from "./use-studio-controller";

const STEPS = ["Price", "Authorize", "Live"] as const;

type Failure = { title: string; message: string; wrongNetwork: boolean };

type Published = { version: ActionVersion; slug: string };

function StepRail({ step }: { step: number }) {
  return (
    <ol aria-label="Publish steps" className="flex items-center px-6 pb-1 pt-2">
      {STEPS.map((label, index) => {
        const done = step > index;
        const current = step === index;
        return (
          <li
            key={label}
            aria-current={current ? "step" : undefined}
            className={cn("flex items-center", index < STEPS.length - 1 && "flex-1")}
          >
            <span className="flex items-center gap-2">
              <span
                className={cn(
                  "inline-flex size-7 items-center justify-center rounded-full border font-mono text-[12px] leading-none transition-colors duration-300",
                  done && "border-ink bg-ink text-pill-ink",
                  current && "border-2 border-ink text-ink",
                  !done && !current && "border-hairline-strong text-ink-3",
                )}
              >
                {done ? <Check aria-hidden="true" className="size-3.5" strokeWidth={3} /> : index + 1}
              </span>
              <span className={cn("text-control font-semibold", !done && !current && "text-ink-3")}>
                {label}
              </span>
            </span>
            {index < STEPS.length - 1 ? (
              <span aria-hidden="true" className="relative mx-3 h-px flex-1 bg-hairline-strong">
                <span
                  className="absolute inset-0 origin-left bg-ink transition-transform duration-500 ease-out-soft"
                  style={{ transform: `scaleX(${done ? 1 : 0})` }}
                />
              </span>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

function RequirementsSummary({ requirements }: { requirements: ActionRequirements }) {
  const lines = describeRequirements(requirements);
  return (
    <section
      aria-label="What agents can do with this"
      className="flex flex-col gap-2 rounded-field border border-hairline-strong bg-surface px-4 py-3"
    >
      <h3 className="mono-label">What agents can do with this</h3>
      <ul className="flex flex-col gap-1.5">
        {lines.map((line) => (
          <li
            key={line.id}
            className={cn("flex items-start gap-2 text-control", line.strong ? "font-semibold text-ink" : "text-ink-2")}
          >
            <i aria-hidden="true" className="mt-[9px] size-1 shrink-0 rounded-full bg-ink-3" />
            <span>{line.text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function PriceStep({ onContinue }: { onContinue: () => void }) {
  const graph = useBuilderStore((state) => state.graph);
  const updateConfig = useBuilderStore((state) => state.updateConfig);
  const node = nodesOfType(graph, "x402_payment")[0];
  const movesFunds = useMemo(() => requirementsOfGraph(graph).moves === "funds", [graph]);

  if (node === undefined) {
    return (
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-1">
          <p className="serif-number text-numeral-lg">Free</p>
          <p className="text-body text-ink-2">
            {movesFunds
              ? "Calling it costs nothing. It moves funds from your wallet only inside the permissions you give an agent."
              : "No x402 Payment node, so callers pay nothing."}
          </p>
        </div>
        <Button className="self-end" dot onClick={onContinue}>
          Continue
        </Button>
      </div>
    );
  }

  const amount = typeof node.config.amount === "string" ? node.config.amount : "";
  const parsed = tryParseQusdc(amount);
  const valid = parsed !== null && parsed > 0n;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <div className="flex items-baseline gap-3">
          <input
            aria-label="Price per call in QUSDC"
            aria-invalid={valid ? undefined : true}
            inputMode="decimal"
            value={amount}
            spellCheck={false}
            onChange={(event) => updateConfig(node.id, { ...node.config, amount: event.target.value })}
            className="serif-number field-sizing-content min-w-[3ch] max-w-full border-b border-hairline-strong bg-transparent text-numeral-lg outline-offset-4 transition-colors duration-200 hover:border-ink-3 focus-visible:border-ink aria-invalid:border-bad"
          />
          <span className="font-mono text-[13px] text-ink-3">QUSDC per call</span>
        </div>
        <p className={cn("text-control", valid ? "text-ink-2" : "text-bad")}>
          {valid ? "Paid to your wallet by every caller." : "Enter an amount above 0, up to 6 decimals."}
        </p>
      </div>
      <Button className="self-end" dot disabled={!valid} onClick={onContinue}>
        Continue
      </Button>
    </div>
  );
}

function AuthorizeStep({
  busy,
  failure,
  onAuthorize,
  onSwitch,
}: {
  busy: "sign" | "publish" | null;
  failure: Failure | null;
  onAuthorize: () => void;
  onSwitch: () => void;
}) {
  const graph = useBuilderStore((state) => state.graph);
  const node = nodesOfType(graph, "x402_payment")[0];
  const price = typeof node?.config.amount === "string" ? node.config.amount : null;
  const wallet = usePorts().wallet.getState().address;
  const requirements = useMemo(() => requirementsOfGraph(graph), [graph]);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start gap-4">
        <Seal state={busy === "publish" ? "pressing" : "idle"} className="size-12" />
        <div className="flex flex-col gap-2">
          <p className="font-serif text-heading tracking-[-0.02em]">Sign to publish</p>
          <p className="flex flex-wrap gap-1.5 font-mono text-[12px] text-ink-2">
            <span className="rounded-pill border border-hairline-strong px-2.5 py-0.5">
              {price !== null ? `${price} QUSDC per call` : "Free"}
            </span>
            {price !== null && wallet !== undefined ? (
              <span className="rounded-pill border border-hairline-strong px-2.5 py-0.5">
                to {shortAddress(wallet)}
              </span>
            ) : null}
            <span className="rounded-pill border border-hairline-strong px-2.5 py-0.5">
              QIE {CHAIN.id}
            </span>
          </p>
        </div>
      </div>
      <RequirementsSummary requirements={requirements} />
      {failure !== null && !busy ? (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-field border border-bad/50 bg-bad-wash px-3 py-2 text-control text-ink"
        >
          <OctagonAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-bad" />
          <span className="min-w-0 flex-1">
            <span className="font-semibold">{failure.title}.</span> {failure.message}
          </span>
        </p>
      ) : null}
      <div className="flex items-center justify-end gap-2">
        {failure?.wrongNetwork === true && !busy ? (
          <Button variant="outline" onClick={onSwitch}>
            Switch network
          </Button>
        ) : null}
        <Button
          dot
          loading={busy !== null}
          loadingLabel={busy === "publish" ? "Publishing" : "Waiting for your wallet"}
          onClick={onAuthorize}
        >
          {failure !== null ? "Try again" : "Authorize"}
        </Button>
      </div>
    </div>
  );
}

function EndpointRow({ label, url, copyLabel }: { label: string; url: string; copyLabel: string }) {
  return (
    <div className="flex items-center gap-2 rounded-field border border-hairline-strong bg-surface-sunken px-3.5 py-2">
      <span className="mono-label shrink-0">{label}</span>
      <span className="min-w-0 flex-1 truncate font-mono text-[12.5px]" title={url}>
        {url}
      </span>
      <CopyButton value={url} label={copyLabel} />
    </div>
  );
}

function LiveStep({ published, onClose }: { published: Published; onClose: () => void }) {
  const { version, slug } = published;
  const owner = usePorts().wallet.getState().address ?? "";
  const paid = version.requirements.paid || version.pricing !== null;
  const price = version.pricing === null ? null : formatQusdcCompact(version.pricing.amountAtomic);
  const specs = triggerInputsOf(version.graph);
  const sample = buildRunInput(specs, sampleRunValues(specs, owner === "" ? null : owner));
  const input = sample.ok ? sample.input : {};

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <p className="font-serif text-title tracking-[-0.025em]">Live</p>
          <p className="text-body text-ink-2">
            {paid
              ? `Callers pay ${price ?? "the set price"} QUSDC per call over x402.`
              : "This action is published as a tool agents can call."}
          </p>
        </div>
        <span aria-hidden="true" className="qas-art qas-art-seal qas-art-fade" />
      </div>
      {paid ? (
        <>
          <EndpointRow label="REST" url={version.endpoints.rest} copyLabel="Copy endpoint" />
          <div className="flex flex-col gap-1.5">
            <CodeBlock
              label="agent-cli"
              code={agentCliCommand({ restUrl: version.endpoints.rest, owner, slug, input })}
              wrap
              copyLabel="Copy command"
            />
            <p className="text-control text-ink-3">
              Paid actions are called over REST, not MCP. The caller&rsquo;s own wallet signs the payment.
            </p>
          </div>
          <p className="text-control text-ink-2">Incoming payments show up in Monitor.</p>
        </>
      ) : (
        <>
          <EndpointRow label="MCP" url={version.endpoints.mcp} copyLabel="Copy endpoint" />
          <div className="flex flex-col gap-1.5">
            <CodeBlock
              label="Claude Code"
              code={claudeCodeCommand({ owner, url: version.endpoints.mcp })}
              wrap
              copyLabel="Copy command"
            />
            <p className="text-control text-ink-3">
              Replace <span className="font-mono">{KEY_PLACEHOLDER}</span> with the key Monitor shows once, when you
              create an agent.
            </p>
          </div>
          <p className="text-control text-ink-2">Create an agent in Monitor to let it call this action.</p>
        </>
      )}
      <RequirementsSummary requirements={version.requirements} />
      <div className="flex items-center justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>
          Done
        </Button>
        <Button asChild dot>
          <Link href="/monitor">Open Monitor</Link>
        </Button>
      </div>
    </div>
  );
}

function PublishBody({ onClose }: { onClose: () => void }) {
  const { api, wallet } = usePorts();
  const controller = useStudioController();
  const queryClient = useQueryClient();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState<"sign" | "publish" | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [published, setPublished] = useState<Published | null>(null);

  async function authorize() {
    setBusy("sign");
    setFailure(null);
    try {
      const state = wallet.getState();
      if (state.status !== "connected") {
        throw new PortError("wallet_missing", "Connect your QIE Wallet to sign.");
      }
      if (state.chainId !== CHAIN.id) {
        throw new PortError("wrong_network", `Switch your wallet to ${CHAIN.name} ${CHAIN.id}.`);
      }
      const { id, slug } = await controller.ensureAction();
      const studio = useStudioStore.getState();
      const graph = useBuilderStore.getState().graph;
      const node = nodesOfType(graph, "x402_payment")[0];
      const price = typeof node?.config.amount === "string" ? `${node.config.amount} QUSDC per call` : "Free";
      const moves = requirementsOfGraph(graph).moves === "funds" ? "yes" : "no";
      await wallet.signMessage(
        [
          `Publish ${studio.name} on Agei`,
          `Price: ${price}`,
          `Moves funds: ${moves}`,
          `Network: QIE ${CHAIN.id}`,
        ].join("\n"),
      );
      setBusy("publish");
      const version = await api.publish.publish(id);
      void queryClient.invalidateQueries({ queryKey: queryKeys.actions });
      void queryClient.invalidateQueries({ queryKey: queryKeys.action(id) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.versions(id) });
      setPublished({ version, slug });
      setStep(2);
    } catch (error) {
      if (error instanceof PortError && error.code === "graph_invalid") {
        const problems = serverProblemsOf(error);
        const byNode: Record<string, string> = {};
        for (const item of problems) {
          if (item.nodeId !== undefined && byNode[item.nodeId] === undefined) {
            byNode[item.nodeId] = item.message;
          }
        }
        const studio = useStudioStore.getState();
        studio.setServerProblems(byNode);
        studio.showNotice({
          tone: "error",
          title: "The server rejected the graph",
          detail: problems[0]?.message,
        });
        onClose();
        return;
      }
      if (error instanceof PortError && error.code === "integration_not_connected") {
        const studio = useStudioStore.getState();
        studio.showNotice({
          tone: "error",
          title: "Connect the integrations this action uses",
          detail: error.message,
          actions: [{ id: "open_connections", label: "Open Connections" }],
        });
        onClose();
        return;
      }
      const described = describeError(error);
      setFailure({
        title: described.title,
        message: described.detail ?? described.message,
        wrongNetwork: error instanceof PortError && error.code === "wrong_network",
      });
    } finally {
      setBusy(null);
    }
  }

  function switchNetwork() {
    wallet.switchChain().then(
      () => setFailure(null),
      (error: unknown) => {
        const described = describeError(error);
        setFailure({ title: described.title, message: described.message, wrongNetwork: true });
      },
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <DialogHeader className="flex-row items-center gap-3">
        <Seal state={step === 2 ? "stamped" : "idle"} className="size-10" />
        <div className="flex flex-col gap-0.5">
          <DialogTitle className="text-title tracking-[-0.025em]">Publish</DialogTitle>
          <DialogDescription className="sr-only">
            Set the price, authorize with your wallet, then copy the endpoint.
          </DialogDescription>
        </div>
      </DialogHeader>
      <StepRail step={step} />
      <div className="scroll-region min-h-[236px] overflow-y-auto px-6 pb-6 pt-5">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={step}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18, ease: [0.2, 0.7, 0.2, 1] }}
          >
            {step === 0 ? <PriceStep onContinue={() => setStep(1)} /> : null}
            {step === 1 ? (
              <AuthorizeStep busy={busy} failure={failure} onAuthorize={authorize} onSwitch={switchNetwork} />
            ) : null}
            {step === 2 && published !== null ? <LiveStep published={published} onClose={onClose} /> : null}
          </motion.div>
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}

export function PublishSheet() {
  const open = useStudioStore((state) => state.publishOpen);
  const setPublishOpen = useStudioStore((state) => state.setPublishOpen);

  return (
    <Dialog open={open} onOpenChange={setPublishOpen}>
      <DialogContent size="md" className="qas-sheet">
        <PublishBody onClose={() => setPublishOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
