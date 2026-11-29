import { type Address, CHAIN, formatQusdc, type Pricing } from "@/lib/contracts";

export const KEY_PLACEHOLDER = "<your-key>";

const AGEI_KEY_REFERENCE = "$" + "{AGEI_KEY}";

export type McpTarget = { serverName: string; url: string };

export function serverNameFor(slug: string): string {
  return `agei-${slug.replace(/_/g, "-")}`;
}

export function serverNameForOwner(owner: Address): string {
  return `agei-${owner.slice(2, 8)}`;
}

export function claudeCodeCommand(target: McpTarget): string {
  return `claude mcp add --transport http ${target.serverName} ${target.url} --header "Authorization: Bearer ${KEY_PLACEHOLDER}"`;
}

export function claudeCodeEnvCommand(target: McpTarget): string {
  return `claude mcp add --transport http ${target.serverName} ${target.url} --header "Authorization: Bearer $AGEI_KEY"`;
}

export function claudeCodeSetup(target: McpTarget, key: string): string {
  return [`export AGEI_KEY=${key}`, claudeCodeEnvCommand(target)].join("\n");
}

export function mcpJson(target: McpTarget): string {
  return JSON.stringify(
    {
      mcpServers: {
        [target.serverName]: {
          type: "http",
          url: target.url,
          headers: { Authorization: `Bearer ${AGEI_KEY_REFERENCE}` },
        },
      },
    },
    null,
    2,
  );
}

export function exportKeyCommand(): string {
  return `export AGEI_KEY=${KEY_PLACEHOLDER}`;
}

export function mcpRemoteCommand(target: McpTarget): string {
  return [
    exportKeyCommand(),
    `npx -y mcp-remote ${target.url} --header "Authorization: Bearer $AGEI_KEY"`,
  ].join("\n");
}

export function curlListToolsCommand(target: McpTarget): string {
  return [
    exportKeyCommand(),
    `curl -sS -X POST ${target.url} \\`,
    `  -H "Authorization: Bearer $AGEI_KEY" \\`,
    `  -H "Content-Type: application/json" \\`,
    `  -H "Accept: application/json, text/event-stream" \\`,
    `  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`,
  ].join("\n");
}

export type AgentCliTarget = {
  studioOrigin: string;
  publisherAddress: string;
  slug: string;
  input: Record<string, unknown>;
};

export function agentCliCommand(target: AgentCliTarget): string {
  return [
    "export AGENT_PRIVATE_KEY=<the agent key you stored when you created the permission>",
    "export AGENT_OWNER_ADDRESS=<the wallet that approved the spending>",
    `agent-cli call --studio ${target.studioOrigin} --owner ${target.publisherAddress} --action ${target.slug} --input '${JSON.stringify(target.input)}'`,
  ].join("\n");
}

export function originOf(url: string): string {
  try {
    return new URL(url).origin;
  } catch {
    return url;
  }
}

export function priceLineOf(description: string): string | null {
  const lines = description.split("\n").map((line) => line.trim());
  const found = lines.reverse().find((line) => line.startsWith("Price:"));
  return found ?? null;
}

export function priceLineFor(pricing: Pricing | null): string {
  if (!pricing) {
    return "Price: free.";
  }
  return `Price: ${formatQusdc(pricing.amountAtomic)} QUSDC per call on ${CHAIN.caip2}. Requires an x402 payment signed against the AgeiGate.`;
}
