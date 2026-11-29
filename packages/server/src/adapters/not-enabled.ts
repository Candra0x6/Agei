import { componentFor, type NodeType, type TemplateKind } from "@agei/shared";
import { type AnyOperation, fail } from "../engine/operation";

export function notEnabledMessage(type: NodeType): string {
  return `${componentFor(type).name} is not enabled on this deployment yet.`;
}

function disabled(
  nodeType: NodeType,
  kind: "read" | "write",
  template: TemplateKind | "x402_call" | null,
  summary: string,
): AnyOperation {
  return {
    nodeType,
    kind,
    template,
    validate: () => [],
    summarize: () => summary,
    run: async () => fail("validation_failed", notEnabledMessage(nodeType)),
  };
}

export const qieIdOperation = disabled("qie_id", "read", null, "Look up a .qie name");
export const apiRequestOperation = disabled("api_request", "read", null, "Call an HTTPS API");
export const x402CallOperation = disabled("x402_call", "write", "x402_call", "Call a paid API");
