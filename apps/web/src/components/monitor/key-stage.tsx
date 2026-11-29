"use client";

import type { Address } from "@/lib/contracts";
import { claudeCodeSetup, serverNameForOwner } from "@/lib/permissions/mcp-snippets";
import { CodeBlock } from "@/components/feedback/code-block";
import { KeyReveal } from "@/components/feedback/key-reveal";

export type KeyStageProps = {
  secret: string;
  owner: Address;
  url: string;
  stored: boolean;
  onStoredChange: (stored: boolean) => void;
};

export function KeyStage({ secret, owner, url, stored, onStoredChange }: KeyStageProps) {
  const setup = claudeCodeSetup({ serverName: serverNameForOwner(owner), url }, secret);
  return (
    <div className="flex flex-col gap-5">
      <KeyReveal
        secret={secret}
        label="Agent key"
        stored={stored}
        onStoredChange={onStoredChange}
        storedLabel="I stored this key somewhere safe"
      />
      <CodeBlock code={setup} label="Connect Claude Code" copyLabel="Copy commands" wrap />
    </div>
  );
}
