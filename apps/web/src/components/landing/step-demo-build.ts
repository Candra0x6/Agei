import {
  BUILD_DROP_ORDER,
  BUILD_ITEM_H,
  BUILD_ITEM_W,
  BUILD_NODE_H,
  BUILD_NODE_W,
  BUILD_NODES,
  BUILD_PALETTE_X,
  buildItemCenter,
  buildItemY,
  buildNodeCenter,
} from "./step-demo-layout";
import { burst, count, createPointer, pulse, sceneIn, sceneOut, press, type Ctx } from "./step-demo-rig";

const FIRST_DROP_AT = 1.3;
const STEP_SECONDS = 1.45;
const REACH_SECONDS = 0.55;
const GRAB_AT = 0.6;
const DRAG_SECONDS = 0.7;
const COIN_SECONDS = 2.1;
const FLOW_FRACTIONS = [0, 0.243, 0.378, 0.622, 0.757, 1] as const;
const COIN_TRAIL_LAG_SECONDS = 0.07;

export function buildBuild(ctx: Ctx) {
  const { tl } = ctx;
  const items = ctx.all("[data-item]");
  const ghosts = ctx.all("[data-ghost]");
  const nodes = ctx.all("[data-node]");
  const wires = ctx.all("[data-wire]");
  const flowPath = ctx.one<SVGPathElement>(".sd-flowpath");
  const coins = ctx.all(".sd-coin");
  const ready = ctx.one(".sd-ready");
  const readySeal = ctx.one(".sd-ready .sd-seal");
  const receiptCount = ctx.one(".sd-recv");
  const palette = ctx.one(".sd-pal");
  const flow = ctx.one(".sd-flow");
  const pointer = createPointer(ctx, "you");

  sceneIn(ctx);
  tl.fromTo(palette, { opacity: 0, x: -14 }, { opacity: 1, x: 0, duration: 0.55 }, 0.05);
  tl.fromTo(flow, { opacity: 0, x: 14 }, { opacity: 1, x: 0, duration: 0.55 }, 0.12);
  tl.fromTo(items, { opacity: 0, x: -10 }, { opacity: 1, x: 0, duration: 0.45, stagger: 0.07, ease: "back.out(1.7)" }, 0.25);
  tl.fromTo(nodes, { opacity: 0, scale: 0.85 }, { opacity: 1, scale: 1, duration: 0.5, stagger: 0.06, ease: "back.out(1.7)" }, 0.35);

  nodes.forEach((node) => {
    tl.set(node.querySelector(".sd-fill"), { opacity: 0 }, 0);
    tl.set(node.querySelector(".sd-slot"), { opacity: 1 }, 0);
  });
  items.forEach((item) => tl.set(item.querySelector(".sd-used"), { opacity: 0, scale: 0.4 }, 0));
  tl.set(wires, { strokeDashoffset: 1 }, 0);
  tl.set(coins, { opacity: 0 }, 0);
  tl.set(ghosts, { opacity: 0, scale: 1, rotation: 0, x: BUILD_PALETTE_X, y: buildItemY(0) }, 0);
  tl.set(ready, { opacity: 0, y: 6 }, 0);
  tl.set(readySeal, { opacity: 0, scale: 2.4 }, 0);

  pointer.show(0.9);

  const grabOffset = { x: -BUILD_ITEM_W / 2, y: -BUILD_ITEM_H / 2 };
  let lastDrop = 0;

  BUILD_DROP_ORDER.forEach(({ item, node }, step) => {
    const itemEl = items[item];
    const ghost = ghosts[item];
    const nodeEl = nodes[node];
    const spot = BUILD_NODES[node];
    if (!itemEl || !ghost || !nodeEl || !spot) return;
    const fill = nodeEl.querySelector(".sd-fill");
    const slot = nodeEl.querySelector(".sd-slot");
    const glow = nodeEl.querySelector(".sd-glow");
    const used = itemEl.querySelector(".sd-used");
    if (!fill || !slot || !glow || !used) return;

    const t0 = FIRST_DROP_AT + step * STEP_SECONDS;
    const from = buildItemCenter(item);
    const to = buildNodeCenter(node);
    const grabAt = t0 + GRAB_AT;
    const dragAt = grabAt + 0.1;
    const dropAt = dragAt + DRAG_SECONDS;

    pointer.move(t0, from, REACH_SECONDS);
    press(tl, itemEl, grabAt, 0.95);
    tl.to(itemEl, { opacity: 0.45, duration: 0.2 }, grabAt);
    tl.set(ghost, { x: BUILD_PALETTE_X, y: buildItemY(item) }, grabAt);
    tl.to(ghost, { opacity: 1, scale: 1.06, rotation: 2, duration: 0.18 }, grabAt);
    tl.to(glow, { opacity: 0.55, duration: 0.3 }, dragAt + 0.2);
    pointer.move(dragAt, to, DRAG_SECONDS, { el: ghost, offset: grabOffset });

    tl.to(ghost, { opacity: 0, scale: 0.92, rotation: 0, duration: 0.2, ease: "power2.in" }, dropAt - 0.04);
    tl.to(slot, { opacity: 0, duration: 0.2 }, dropAt - 0.02);
    tl.fromTo(fill, { opacity: 0, scale: 0.7 }, { opacity: 1, scale: 1, duration: 0.6, ease: "back.out(2.8)" }, dropAt);
    pulse(tl, glow, dropAt, 1.14);
    tl.to(used, { opacity: 1, scale: 1, duration: 0.4, ease: "back.out(3)" }, dropAt);
    burst(ctx, dropAt + 0.04, { x: spot.x + BUILD_NODE_W / 2, y: spot.y + BUILD_NODE_H / 2 }, "star", 4);

    if (step >= 1) {
      const wire = wires[step - 1];
      if (wire) tl.to(wire, { strokeDashoffset: 0, duration: 0.45, ease: "power2.inOut" }, dropAt + 0.12);
    }
    lastDrop = dropAt;
  });

  pointer.hide(lastDrop + 0.5);
  const lastWire = wires[wires.length - 1];
  if (lastWire) tl.to(lastWire, { strokeDashoffset: 0, duration: 0.45, ease: "power2.inOut" }, lastDrop + 0.45);
  const readyAt = lastDrop + 0.7;
  tl.to(ready, { opacity: 1, y: 0, duration: 0.45 }, readyAt);
  tl.fromTo(readySeal, { opacity: 0, scale: 2.4, rotation: -24 }, { opacity: 1, scale: 1, rotation: 0, duration: 0.5, ease: "back.out(3)" }, readyAt + 0.1);

  const length = flowPath.getTotalLength();
  const coinStart = readyAt + 0.7;
  coins.forEach((coin, index) => {
    const proxy = { t: 0 };
    const start = coinStart + index * COIN_TRAIL_LAG_SECONDS;
    const place = () => {
      const point = flowPath.getPointAtLength(proxy.t * length);
      coin.style.transform = `translate(${point.x}px, ${point.y}px)`;
    };
    tl.to(coin, { opacity: index === 0 ? 1 : 0.55 - index * 0.2, duration: 0.15 }, start);
    tl.fromTo(proxy, { t: 0 }, { t: 1, duration: COIN_SECONDS, ease: "none", onUpdate: place }, start);
    tl.to(coin, { opacity: 0, duration: 0.2 }, start + COIN_SECONDS);
  });

  nodes.forEach((node, index) => {
    const glow = node.querySelector(".sd-glow");
    const fraction = FLOW_FRACTIONS[index];
    if (!glow || fraction === undefined) return;
    const at = coinStart + fraction * COIN_SECONDS;
    pulse(tl, glow, at, 1.18);
    tl.fromTo(node, { scale: 1 }, { scale: 1.04, duration: 0.14, yoyo: true, repeat: 1, ease: "power1.out" }, at);
  });

  const receiptAt = coinStart + COIN_SECONDS;
  const lastNode = nodes[nodes.length - 1];
  const lastFill = lastNode?.querySelector(".sd-fill");
  const lastSlot = lastNode?.querySelector(".sd-slot");
  if (lastFill && lastSlot) {
    tl.to(lastSlot, { opacity: 0, duration: 0.2 }, receiptAt - 0.2);
    tl.fromTo(lastFill, { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.55, ease: "back.out(2.6)" }, receiptAt - 0.2);
  }
  count(ctx, receiptCount, 0, 0.2, receiptAt - 0.15, 0.6, 2);
  const endNode = BUILD_NODES[BUILD_NODES.length - 1];
  if (endNode) burst(ctx, receiptAt, { x: endNode.x + BUILD_NODE_W / 2, y: endNode.y + 10 }, "mix", 8);

  sceneOut(ctx, receiptAt + 1.9);
}
