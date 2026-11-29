import { nodeLabel } from "./catalog";
import {
  type ActionGraph,
  ancestorsOf,
  edgeHandle,
  findNode,
  handlesOf,
  isWorkNode,
  isWriteNode,
  nodesOfType,
  outgoingEdges,
  reachableFrom,
  topologicalOrder,
} from "./graph";
import { INTEGRATION_BY_ID, type IntegrationId, integrationForNode } from "./integrations";
import { nodeConfigSchemas, parseNodeConfig } from "./node-config";
import { collectStrings, extractReferences, triggerInputNames } from "./template";

export const PROBLEM_CODES = [
  "no_trigger",
  "multiple_triggers",
  "no_respond",
  "cycle",
  "unreachable_node",
  "dangling_output",
  "required_config_missing",
  "template_unresolved",
  "multiple_payment_nodes",
  "payment_after_work",
  "payment_requires_qusdc",
  "secret_unknown",
  "write_node_limit",
  "work_after_write",
  "payment_with_write",
  "integration_not_connected",
] as const;

export type ProblemCode = (typeof PROBLEM_CODES)[number];

export type GraphProblem = {
  nodeId?: string;
  code: ProblemCode;
  message: string;
};

export type ValidationResult =
  | { ok: true; problems: []; warnings: GraphProblem[] }
  | { ok: false; problems: GraphProblem[]; warnings: GraphProblem[] };

export type ValidateOptions = {
  secretNames?: readonly string[];
  connectedIntegrations?: readonly IntegrationId[];
};

export function validateGraph(graph: ActionGraph, options: ValidateOptions = {}): ValidationResult {
  const problems: GraphProblem[] = [];
  const warnings: GraphProblem[] = [];
  const add = (problem: GraphProblem) => problems.push(problem);

  const triggers = nodesOfType(graph, "trigger");
  const responds = nodesOfType(graph, "respond");
  const payments = nodesOfType(graph, "x402_payment");

  if (triggers.length === 0) {
    add({ code: "no_trigger", message: "Add a Trigger. Every action starts from one." });
  }
  if (triggers.length > 1) {
    for (const extra of triggers.slice(1)) {
      add({ nodeId: extra.id, code: "multiple_triggers", message: "An action can have only one Trigger." });
    }
  }
  if (responds.length === 0) {
    add({ code: "no_respond", message: "Add a Respond node so the caller gets a result." });
  }
  if (topologicalOrder(graph) === null) {
    add({ code: "cycle", message: "The graph has a loop. A run must move forward from start to finish." });
  }

  const trigger = triggers[0];
  if (trigger) {
    const reachable = reachableFrom(graph, trigger.id);
    for (const node of graph.nodes) {
      if (!reachable.has(node.id)) {
        add({
          nodeId: node.id,
          code: "unreachable_node",
          message: `${nodeLabel(node)} is not connected to the Trigger, so it never runs.`,
        });
      }
    }
  }

  for (const node of graph.nodes) {
    if (node.type === "respond") {
      continue;
    }
    const outputs = handlesOf(node.type).outputs;
    for (const handle of outputs) {
      const used = outgoingEdges(graph, node.id).some((edge) => edgeHandle(graph, edge) === handle);
      if (!used) {
        const where = node.type === "condition" ? ` on its ${handle} branch` : "";
        add({
          nodeId: node.id,
          code: "dangling_output",
          message: `${nodeLabel(node)} leads nowhere${where}. Connect it to the next step or a Respond node.`,
        });
      }
    }
  }

  const knownSecrets = options.secretNames ? new Set(options.secretNames) : null;
  const triggerInputs = new Set(triggerInputNames(graph));

  for (const node of graph.nodes) {
    const parsed = parseNodeConfig(node.type, node.config);
    if (!parsed.ok) {
      for (const issue of parsed.issues) {
        const field = issue.path === "" ? "settings" : issue.path;
        add({
          nodeId: node.id,
          code: "required_config_missing",
          message: `${nodeLabel(node)}: ${field} ${issue.message}.`,
        });
      }
    }
    if (node.type === "trigger") {
      continue;
    }
    const upstream = ancestorsOf(graph, node.id);
    for (const template of collectStrings(node.config)) {
      for (const reference of extractReferences(template)) {
        if (reference.kind === "invalid") {
          add({ nodeId: node.id, code: "template_unresolved", message: `${nodeLabel(node)}: ${reference.problem}` });
        } else if (reference.kind === "trigger") {
          const name = reference.path[0];
          if (name === undefined || !triggerInputs.has(name)) {
            add({
              nodeId: node.id,
              code: "template_unresolved",
              message: `${nodeLabel(node)}: {{${reference.raw}}} uses a Trigger input that does not exist.`,
            });
          }
        } else if (reference.kind === "node") {
          const target = findNode(graph, reference.nodeId);
          if (!target) {
            add({
              nodeId: node.id,
              code: "template_unresolved",
              message: `${nodeLabel(node)}: {{${reference.raw}}} points to a node that does not exist.`,
            });
          } else if (!upstream.has(target.id)) {
            add({
              nodeId: node.id,
              code: "template_unresolved",
              message: `${nodeLabel(node)}: {{${reference.raw}}} uses ${nodeLabel(target)}, which does not run before this node.`,
            });
          }
        } else if (knownSecrets && !knownSecrets.has(reference.name)) {
          warnings.push({
            nodeId: node.id,
            code: "secret_unknown",
            message: `${nodeLabel(node)} uses the secret ${reference.name}, which is not defined in Settings yet.`,
          });
        }
      }
    }
  }

  if (payments.length > 1) {
    for (const extra of payments.slice(1)) {
      add({
        nodeId: extra.id,
        code: "multiple_payment_nodes",
        message: "An action can charge only once. Keep one x402 Payment node.",
      });
    }
  }

  for (const payment of payments) {
    const config = nodeConfigSchemas.x402_payment.safeParse(payment.config);
    if (config.success && config.data.token !== "QUSDC") {
      add({
        nodeId: payment.id,
        code: "payment_requires_qusdc",
        message: "x402 Payment accepts QUSDC only.",
      });
    }
  }

  const firstPayment = payments[0];
  if (firstPayment) {
    const ancestors = ancestorsOf(graph, firstPayment.id);
    const reachable = trigger ? reachableFrom(graph, trigger.id) : new Set<string>();
    for (const node of graph.nodes) {
      if (!isWorkNode(node.type)) {
        continue;
      }
      if (ancestors.has(node.id)) {
        add({
          nodeId: firstPayment.id,
          code: "payment_after_work",
          message: `x402 Payment must come before ${nodeLabel(node)}, otherwise it does work before the caller has paid.`,
        });
      } else if (reachable.has(node.id) && !ancestorsOf(graph, node.id).has(firstPayment.id)) {
        add({
          nodeId: node.id,
          code: "payment_after_work",
          message: `${nodeLabel(node)} can run without the caller paying. Place it after the x402 Payment node.`,
        });
      }
    }
  }

  const writes = graph.nodes.filter((node) => isWriteNode(node.type));
  for (const extra of writes.slice(1)) {
    add({
      nodeId: extra.id,
      code: "write_node_limit",
      message: `${nodeLabel(extra)} is a second node that moves funds. An action can have only one, so keep a single QUSDC Transfer, QIEDEX Swap or Call paid API node.`,
    });
  }

  const reportedAfterWrite = new Set<string>();
  for (const write of writes) {
    for (const reachedId of reachableFrom(graph, write.id)) {
      const reached = findNode(graph, reachedId);
      if (reached && reached.id !== write.id && isWorkNode(reached.type) && !reportedAfterWrite.has(reached.id)) {
        reportedAfterWrite.add(reached.id);
        add({
          nodeId: reached.id,
          code: "work_after_write",
          message: `${nodeLabel(reached)} runs after ${nodeLabel(write)}, which moves funds. Put reads before the money step. Only a Condition or Respond may follow it.`,
        });
      }
    }
  }

  const firstWrite = writes[0];
  if (firstWrite) {
    for (const payment of payments) {
      add({
        nodeId: payment.id,
        code: "payment_with_write",
        message: `x402 Payment cannot be combined with ${nodeLabel(firstWrite)}. A paid action cannot also move funds.`,
      });
    }
  }

  if (options.connectedIntegrations) {
    const connected = new Set<IntegrationId>(options.connectedIntegrations);
    for (const node of graph.nodes) {
      const integration = integrationForNode(node.type);
      if (integration !== null && !connected.has(integration)) {
        const name = INTEGRATION_BY_ID[integration].name;
        add({
          nodeId: node.id,
          code: "integration_not_connected",
          message: `${nodeLabel(node)} needs ${name}. Connect ${name} in the Connections panel first.`,
        });
      }
    }
  }

  if (problems.length === 0) {
    return { ok: true, problems: [], warnings };
  }
  return { ok: false, problems, warnings };
}
