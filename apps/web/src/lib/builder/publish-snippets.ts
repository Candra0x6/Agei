export const AGEI_KEY_ENV = "AGEI_KEY";
export const KEY_PLACEHOLDER = "<your-key>";

export function ownerShort(owner: string): string {
  return owner.replace(/^0x/i, "").slice(0, 4).toLowerCase();
}

export function originOf(url: string): string {
  try {
    return new URL(url).origin;
  } catch {
    return url;
  }
}

export function claudeCodeCommand(args: { owner: string; url: string }): string {
  return [
    `export ${AGEI_KEY_ENV}=${KEY_PLACEHOLDER}`,
    `claude mcp add --transport http agei-${ownerShort(args.owner)} ${args.url} --header "Authorization: Bearer $${AGEI_KEY_ENV}"`,
  ].join("\n");
}

export function agentCliCommand(args: {
  restUrl: string;
  owner: string;
  slug: string;
  input: Record<string, unknown>;
}): string {
  return [
    "agent-cli address",
    `agent-cli call --url ${originOf(args.restUrl)} --owner ${args.owner.toLowerCase()} --action ${args.slug} --input '${JSON.stringify(args.input)}'`,
  ].join("\n");
}
