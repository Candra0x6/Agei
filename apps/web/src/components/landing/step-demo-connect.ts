import { CONNECT_HUB, CONNECT_TILE_H, CONNECT_TILE_W, CONNECT_TILES, connectPillCenter } from "./step-demo-layout";
import { burst, createPointer, hover, press, pulse, sceneIn, sceneOut, setText, unhover, type Ctx } from "./step-demo-rig";

const FIRST_CLICK_AT = 1.9;
const STEP_SECONDS = 1.3;
const FLIP_HALF_SECONDS = 0.14;

export function buildConnect(ctx: Ctx) {
  const { tl } = ctx;
  const tiles = ctx.all("[data-tile]");
  const total = tiles.length;
  const countEl = ctx.one(".sd-count");
  const barFill = ctx.one(".sd-bar-fill");
  const hub = ctx.one(".sd-hub");
  const hubOff = ctx.one(".sd-hub-off");
  const hubOn = ctx.one(".sd-hub-on");
  const hubSeal = ctx.one(".sd-hub .sd-seal");
  const hubGlow = ctx.one(".sd-hub > .sd-glow");
  const head = ctx.one(".sd-head");
  const bar = ctx.one(".sd-bar");
  const pointer = createPointer(ctx, "you");

  sceneIn(ctx);
  tl.fromTo(head, { opacity: 0, y: -8 }, { opacity: 1, y: 0, duration: 0.5 }, 0.05);
  tl.fromTo([...tiles, hub], { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.55, stagger: 0.07, ease: "back.out(1.6)" }, 0.1);
  tl.fromTo(bar, { opacity: 0 }, { opacity: 1, duration: 0.4 }, 0.5);

  tiles.forEach((tile) => {
    tl.set(tile.querySelector(".sd-lit"), { opacity: 0 }, 0);
    tl.set(tile.querySelector(".sd-pill-off"), { opacity: 1 }, 0);
    tl.set(tile.querySelector(".sd-pill-on"), { opacity: 0 }, 0);
    tl.set(tile.querySelector(".sd-seal-dot"), { opacity: 0, scale: 2.4 }, 0);
  });
  tl.set(barFill, { scaleX: 0 }, 0);
  tl.set(hubOff, { opacity: 1 }, 0);
  tl.set(hubOn, { opacity: 0 }, 0);
  tl.set(hubSeal, { opacity: 0, scale: 2.4 }, 0);
  setText(ctx, countEl, "0", 0, "0");

  pointer.show(0.8);

  tiles.forEach((tile, index) => {
    const lit = tile.querySelector(".sd-lit");
    const pill = tile.querySelector(".sd-pill");
    const pillOff = tile.querySelector(".sd-pill-off");
    const pillOn = tile.querySelector(".sd-pill-on");
    const dot = tile.querySelector(".sd-seal-dot");
    const glow = tile.querySelector(".sd-glow");
    if (!lit || !pill || !pillOff || !pillOn || !dot || !glow) return;

    const clickAt = FIRST_CLICK_AT + index * STEP_SECONDS;
    const arrive = clickAt - 0.12;
    const spot = CONNECT_TILES[index];
    pointer.move(arrive - 0.8, connectPillCenter(index), 0.8);
    hover(tl, tile, glow, arrive - 0.25);
    tl.to(pill, { scale: 1.05, duration: 0.2 }, arrive - 0.2);
    pointer.click(clickAt);
    press(tl, pill, clickAt, 0.92);

    const flipAt = clickAt + 0.08;
    tl.to(tile, { scaleX: 0.05, duration: FLIP_HALF_SECONDS, ease: "power2.in" }, flipAt);
    tl.set(lit, { opacity: 1 }, flipAt + FLIP_HALF_SECONDS);
    tl.set(pillOff, { opacity: 0 }, flipAt + FLIP_HALF_SECONDS);
    tl.set(pillOn, { opacity: 1 }, flipAt + FLIP_HALF_SECONDS);
    tl.to(tile, { scaleX: 1, y: 0, duration: 0.55, ease: "back.out(2.4)" }, flipAt + FLIP_HALF_SECONDS);
    tl.to(pill, { scale: 1, duration: 0.2 }, flipAt + FLIP_HALF_SECONDS);
    tl.to(glow, { opacity: 0, duration: 0.2 }, flipAt + FLIP_HALF_SECONDS);
    tl.fromTo(dot, { opacity: 0, scale: 2.4, rotation: -24 }, { opacity: 1, scale: 1, rotation: 0, duration: 0.4, ease: "back.out(3)" }, flipAt + 0.3);
    pulse(tl, glow, flipAt + 0.3);
    if (spot) burst(ctx, flipAt + 0.34, { x: spot.x + CONNECT_TILE_W - 22, y: spot.y + 22 }, "star", 5);

    setText(ctx, countEl, String(index + 1), flipAt + 0.3, "0");
    tl.to(barFill, { scaleX: (index + 1) / total, duration: 0.55, ease: "power2.inOut" }, flipAt + 0.25);
    unhover(tl, tile, null, flipAt + 0.6);
  });

  const lastClickEnd = FIRST_CLICK_AT + (total - 1) * STEP_SECONDS + 0.6;
  pointer.move(lastClickEnd, { x: CONNECT_HUB.x + CONNECT_TILE_W - 8, y: CONNECT_HUB.y + CONNECT_TILE_H + 12 }, 0.7);
  pointer.hide(lastClickEnd + 0.7);

  const hubAt = lastClickEnd + 0.3;
  tl.to(hubOff, { opacity: 0, duration: 0.25 }, hubAt);
  tl.to(hubOn, { opacity: 1, duration: 0.3 }, hubAt);
  tl.to(hub, { scale: 1.04, duration: 0.18, ease: "power2.out" }, hubAt + 0.1);
  tl.to(hub, { scale: 1, duration: 0.5, ease: "back.out(3)" }, hubAt + 0.28);
  tl.fromTo(hubSeal, { opacity: 0, scale: 2.4, rotation: -24 }, { opacity: 1, scale: 0.92, rotation: 0, duration: 0.2, ease: "power4.in" }, hubAt + 0.1);
  tl.to(hubSeal, { scale: 1, duration: 0.4, ease: "back.out(3)" }, hubAt + 0.3);
  pulse(tl, hubGlow, hubAt + 0.3, 1.1);
  burst(ctx, hubAt + 0.32, { x: CONNECT_HUB.x + CONNECT_TILE_W / 2, y: CONNECT_HUB.y + 38 }, "mix", 8);

  sceneOut(ctx, hubAt + 2.3);
}
