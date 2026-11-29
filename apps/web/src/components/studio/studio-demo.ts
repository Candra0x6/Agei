import { type ActionGraph, walletInsightGraph } from "@/lib/contracts";

const COLUMN_X: Record<string, number> = {
  trigger: 0,
  payment: 270,
  wallet: 540,
  check: 810,
  respond_yes: 1080,
  respond_no: 1080,
};

const ROW_Y: Record<string, number> = {
  trigger: 150,
  payment: 150,
  wallet: 150,
  check: 150,
  respond_yes: 40,
  respond_no: 262,
};

export function studioDemoGraph(): ActionGraph {
  const source = walletInsightGraph();
  return {
    ...source,
    nodes: source.nodes.map((node) => ({
      ...node,
      position: {
        x: COLUMN_X[node.id] ?? node.position.x,
        y: ROW_Y[node.id] ?? node.position.y,
      },
    })),
  };
}
