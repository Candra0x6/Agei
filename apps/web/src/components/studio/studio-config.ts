import { NODE_TYPES, type NodeType } from "@/lib/contracts";

export const PALETTE_MIME = "application/x-agei-node-type";

export function isNodeType(value: string): value is NodeType {
  return (NODE_TYPES as readonly string[]).includes(value);
}

export const DEFAULT_ACTION_NAME = "Untitled action";
export const DEFAULT_ACTION_DESCRIPTION = "Built in Agei Studio.";

export const NARROW_BREAKPOINT = 768;

export const RUN_DWELL_MS = 360;

export const SIDEBAR_EXPANDED_WIDTH = 276;
export const CONNECTIONS_ANCHOR_ID = "studio-connections";
