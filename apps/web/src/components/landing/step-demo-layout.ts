export const STAGE_W = 460;
export const STAGE_H = 320;

export type Point = { x: number; y: number };

export const POINTER_HOME: Point = { x: 448, y: 304 };

export const CONNECT_TILE_W = 140;
export const CONNECT_TILE_H = 104;
const CONNECT_COLS = [10, 160, 310] as const;
const CONNECT_ROWS = [56, 170] as const;

export const CONNECT_TILES: readonly Point[] = [
  { x: CONNECT_COLS[0], y: CONNECT_ROWS[0] },
  { x: CONNECT_COLS[1], y: CONNECT_ROWS[0] },
  { x: CONNECT_COLS[2], y: CONNECT_ROWS[0] },
  { x: CONNECT_COLS[0], y: CONNECT_ROWS[1] },
  { x: CONNECT_COLS[1], y: CONNECT_ROWS[1] },
];

export const CONNECT_HUB: Point = { x: CONNECT_COLS[2], y: CONNECT_ROWS[1] };

export function connectPillCenter(index: number): Point {
  const tile = CONNECT_TILES[index] ?? CONNECT_TILES[0] ?? { x: 0, y: 0 };
  return { x: tile.x + 70, y: tile.y + 86 };
}

export const BUILD_NODE_W = 128;
export const BUILD_NODE_H = 48;
export const BUILD_ITEM_W = 108;
export const BUILD_ITEM_H = 38;
export const BUILD_PALETTE_X = 18;

export function buildItemY(index: number): number {
  return 44 + index * 46;
}

export function buildItemCenter(index: number): Point {
  return { x: BUILD_PALETTE_X + BUILD_ITEM_W / 2, y: buildItemY(index) + BUILD_ITEM_H / 2 };
}

export const BUILD_NODES: readonly Point[] = [
  { x: 154, y: 30 },
  { x: 316, y: 30 },
  { x: 316, y: 120 },
  { x: 154, y: 120 },
  { x: 154, y: 210 },
  { x: 316, y: 210 },
];

export function buildNodeCenter(index: number): Point {
  const node = BUILD_NODES[index] ?? { x: 0, y: 0 };
  return { x: node.x + BUILD_NODE_W / 2, y: node.y + BUILD_NODE_H / 2 };
}

export const BUILD_WIRES = [
  "M282 54H316",
  "M380 78V120",
  "M316 144H282",
  "M218 168V210",
  "M282 234H316",
] as const;

export const BUILD_FLOW_PATH = "M218 54H380V144H218V234H380";

export const BUILD_DROP_ORDER: readonly { item: number; node: number }[] = [
  { item: 0, node: 0 },
  { item: 3, node: 1 },
  { item: 2, node: 2 },
  { item: 1, node: 3 },
  { item: 4, node: 4 },
];

export const RULE_TRACK_X = 150;
export const RULE_TRACK_W = 210;
export const RULE_ROWS = { perCall: 84, perDay: 130, expiry: 176, allow: 222 } as const;
export type RuleSlider = { from: number; to: number; min: number; max: number };
export const RULE_PER_CALL: RuleSlider = { from: 0.1, to: 0.5, min: 0.01, max: 0.05 };
export const RULE_PER_DAY: RuleSlider = { from: 0.133, to: 0.667, min: 0.02, max: 0.1 };
export const RULE_SAVE: Point = { x: 83, y: 282 };
export const RULE_SEG_W = 70;

export function ruleHandleX(fraction: number): number {
  return RULE_TRACK_X + RULE_TRACK_W * fraction;
}

export function ruleSegCenter(index: number): Point {
  return { x: RULE_TRACK_X + RULE_SEG_W * index + RULE_SEG_W / 2, y: RULE_ROWS.expiry };
}

export const RULE_CHIP_ALLOW: Point = { x: 291, y: RULE_ROWS.allow };

export const EXEC_CARD_W = 440;
export const EXEC_CARD_H = 92;
export const EXEC_CARDS: readonly Point[] = [
  { x: 10, y: 10 },
  { x: 10, y: 108 },
];
export const EXEC_PANEL: Point = { x: 10, y: 214 };
export const EXEC_LANE_FROM = 96;
export const EXEC_LANE_TO = 300;
export const EXEC_GATE_X = 196;
export const EXEC_LANE_Y = 69;

export function execCallCenter(index: number): Point {
  const card = EXEC_CARDS[index] ?? EXEC_CARDS[0] ?? { x: 0, y: 0 };
  return { x: card.x + 49, y: card.y + 69 };
}

export const EXEC_APPROVE: Point = { x: 386, y: 282 };
