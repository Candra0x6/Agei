"use client";

import { useMutation } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { ChevronsUpDown, CircleAlert, CircleCheck, Plug } from "lucide-react";
import { type Address, type Agent, describeError, type KeyState, shortAddress } from "@/lib/contracts";
import { claudeCodeEnvCommand, serverNameForOwner } from "@/lib/permissions/mcp-snippets";
import { Button } from "@/components/ui/button";
import { PaperArt } from "@/components/ui/paper-art";
import { CopyButton } from "@/components/ui/copy-button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils/cn";
import type { ConnectionProbe } from "@/lib/ports/types";

export type McpStatusProps = {
  owner: Address;
  agents: readonly Agent[];
  selected: Agent | null;
  onSelect: (id: string) => void;
  probe: (agentId: string) => Promise<ConnectionProbe>;
};

const KEY_STATE_LABEL: Record<KeyState, string> = {
  active: "Key active",
  expired: "Key expired",
  revoked: "Key revoked",
  none: "No MCP key",
};

function KeyDot({ state }: { state: KeyState }) {
  const live = state === "active";
  return (
    <span className="relative inline-flex size-2.5 shrink-0" aria-hidden="true">
      {live ? <span className="absolute inset-0 rounded-full bg-bad opacity-60 motion-safe:animate-ping" /> : null}
      <span
        className={cn(
          "relative size-2.5 rounded-full",
          live ? "bg-bad" : "border border-dashed border-ink-3 bg-transparent",
        )}
      />
    </span>
  );
}

function ConnectionTest({ agent, probe }: { agent: Agent; probe: McpStatusProps["probe"] }) {
  const test = useMutation({ mutationFn: () => probe(agent.id) });
  const failure = test.error ? describeError(test.error) : null;
  const external = agent.delegateMode === "external";

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <Button
          loading={test.isPending}
          loadingLabel="Testing"
          disabled={external}
          leading={<Plug aria-hidden="true" />}
          onClick={() => test.mutate()}
        >
          Test connection
        </Button>
        {external ? (
          <p className="text-control text-ink-3">This agent signs with its own key, so there is no MCP endpoint to test.</p>
        ) : null}
      </div>
      <div aria-live="polite">
        <AnimatePresence mode="wait" initial={false}>
          {test.isSuccess ? (
            <motion.div
              key="ok"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
              className="flex flex-wrap items-center gap-2"
            >
              <span className="inline-flex h-7 items-center gap-1.5 rounded-pill border border-ok/40 bg-ok-wash px-3 font-mono text-label uppercase leading-none text-ok">
                <CircleCheck aria-hidden="true" className="size-3.5" />
                OK, {test.data.tools.length} {test.data.tools.length === 1 ? "tool" : "tools"}
              </span>
              {test.data.tools.map((tool) => (
                <span
                  key={tool.name}
                  className="inline-flex h-7 items-center gap-1.5 rounded-pill border border-hairline-strong px-3 font-mono text-[12px] leading-none tracking-normal text-ink"
                >
                  <CircleCheck aria-hidden="true" className="size-3.5 text-ok" />
                  {tool.name}
                </span>
              ))}
            </motion.div>
          ) : failure ? (
            <motion.div
              key="error"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
              className="flex flex-col gap-1.5"
            >
              <span className="inline-flex h-7 w-fit items-center gap-1.5 rounded-pill border border-bad/40 bg-bad-wash px-3 font-mono text-label leading-none text-bad">
                <CircleAlert aria-hidden="true" className="size-3.5" />
                401 {failure.code}
              </span>
              <p className="text-control text-ink">
                <span className="font-semibold">{failure.title}.</span> {failure.message}
              </p>
              {failure.hint ? <p className="text-control text-ink-2">{failure.hint}</p> : null}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}

export function McpStatus({ owner, agents, selected, onSelect, probe }: McpStatusProps) {
  const url = selected?.mcpUrl ?? "";
  const keyState: KeyState = selected?.keyState ?? "none";
  const managed = selected !== null && selected.delegateMode === "managed";
  const command = claudeCodeEnvCommand({ serverName: serverNameForOwner(owner), url });
  const prefix = selected?.keyPrefix ?? null;

  return (
    <section
      aria-labelledby="monitor-mcp"
      className="paper-card paper-card--ornate paper-lift flex flex-col gap-4 p-6"
    >
      <span key={`${selected?.id ?? "none"}:${keyState}`} aria-hidden="true" className="paper-sweep" />
      <PaperArt name="coin" width={54} rotate={12} className="absolute -right-4 -top-5 z-[5] hidden sm:block" />
      <div className="relative z-[2] flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
          <span className="inline-flex items-center gap-2">
            <KeyDot state={keyState} />
            <span className="font-mono text-[11px] uppercase leading-4 text-ink-2">{KEY_STATE_LABEL[keyState]}</span>
          </span>
          {selected === null ? (
            <h2 id="monitor-mcp" className="font-serif text-[22px] font-normal leading-7 tracking-[-0.02em] text-ink">
              No agent yet
            </h2>
          ) : agents.length > 1 ? (
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label="Choose the agent to connect"
                className="inline-flex h-9 max-w-full items-center gap-2 rounded-pill border border-hairline-strong px-3.5 font-serif text-[18px] leading-none tracking-[-0.02em] text-ink transition-colors duration-200 hover:border-ink data-[state=open]:border-ink pointer-coarse:h-11"
              >
                <span id="monitor-mcp" className="truncate">
                  {selected.label}
                </span>
                <ChevronsUpDown aria-hidden="true" className="size-4 shrink-0 text-ink-3" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                <DropdownMenuRadioGroup value={selected.id} onValueChange={onSelect}>
                  {agents.map((agent) => (
                    <DropdownMenuRadioItem key={agent.id} value={agent.id}>
                      <span className="flex-1">{agent.label}</span>
                      <span className="font-mono text-[11px] uppercase text-ink-3">{KEY_STATE_LABEL[agent.keyState]}</span>
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <h2
              id="monitor-mcp"
              className="truncate font-serif text-[22px] font-normal leading-7 tracking-[-0.02em] text-ink"
            >
              {selected.label}
            </h2>
          )}
          {selected !== null ? (
            <span className="font-mono text-[12px] leading-4 text-ink-3">
              {managed
                ? prefix === null
                  ? "No key prefix"
                  : `${prefix}…`
                : `Signs with ${shortAddress(selected.delegateAddress)}`}
            </span>
          ) : null}
        </div>
      </div>

      {selected === null ? (
        <p className="relative z-[2] max-w-[560px] text-body text-ink-2">
          Add an agent below. Agei gives it a key and the one command that connects Claude Code to your actions.
        </p>
      ) : (
        <>
          <div className="relative z-[2] flex flex-col gap-2">
            <div className="paper-field flex min-w-0 items-center gap-1 rounded-field border border-hairline bg-surface pl-3.5 pr-1">
              <span className="mono-label shrink-0">MCP</span>
              <code
                className="min-w-0 flex-1 truncate px-2 py-2.5 font-mono text-[12.5px] tracking-normal text-ink"
                title={url}
              >
                {url}
              </code>
              <CopyButton value={url} label="Copy endpoint" />
            </div>
            {managed && keyState !== "revoked" ? (
              <div className="paper-field flex min-w-0 items-center gap-1 rounded-field border border-hairline bg-surface pl-3.5 pr-1">
                <span className="mono-label shrink-0">Claude</span>
                <code
                  tabIndex={0}
                  className="scroll-region min-w-0 flex-1 whitespace-nowrap px-2 py-2.5 font-mono text-[12.5px] tracking-normal text-ink"
                >
                  {command}
                </code>
                <CopyButton value={command} label="Copy command" />
              </div>
            ) : null}
            <p className="text-control text-ink-3">
              {!managed
                ? "This agent signs with the key you brought, so it needs no MCP key."
                : keyState === "revoked"
                  ? "This key was revoked. Add a new agent to connect Claude Code again."
                  : "Set AGEI_KEY to the key shown once when the agent was created. Agei keeps no copy of it."}
            </p>
          </div>
          <div className="relative z-[2]">
            <ConnectionTest key={selected.id} agent={selected} probe={probe} />
          </div>
        </>
      )}
    </section>
  );
}
