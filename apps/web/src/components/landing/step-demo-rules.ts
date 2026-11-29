import { RULE_CHIP_ALLOW, RULE_PER_CALL, RULE_PER_DAY, RULE_ROWS, RULE_SAVE, RULE_SEG_W, RULE_TRACK_W, type RuleSlider, ruleHandleX, ruleSegCenter } from "./step-demo-layout";
import { burst, count, createPointer, hover, press, pulse, sceneIn, sceneOut, unhover, type Ctx, type Tl } from "./step-demo-rig";

const DRAG_SECONDS = 1.1;
const REACH_SECONDS = 0.8;
const STAMP_POINT = { x: 366, y: 280 } as const;

function dragSlider(ctx: Ctx, index: number, row: number, spec: RuleSlider, at: number, pointer: ReturnType<typeof createPointer>, tl: Tl) {
  const handle = ctx.all(".sd-handle")[index];
  const fill = ctx.all(".sd-tfill")[index];
  const tip = ctx.all(".sd-tip")[index];
  const tipNum = ctx.all(".sd-tip-num")[index];
  const value = ctx.all(".sd-rval-num")[index];
  if (!handle || !fill || !tip || !tipNum || !value) return at;

  const delta = (spec.to - spec.from) * RULE_TRACK_W;
  const grabAt = at + REACH_SECONDS + 0.1;
  const dragAt = grabAt + 0.12;
  const dropAt = dragAt + DRAG_SECONDS;

  pointer.move(at, { x: ruleHandleX(spec.from), y: row }, REACH_SECONDS);
  tl.to(handle, { scale: 1.14, duration: 0.18, ease: "power2.out" }, grabAt);
  pointer.click(grabAt);
  tl.fromTo(tip, { opacity: 0, y: 4 }, { opacity: 1, y: 0, duration: 0.25 }, grabAt + 0.05);

  pointer.move(dragAt, { x: ruleHandleX(spec.to), y: row }, DRAG_SECONDS);
  tl.fromTo(handle, { x: -delta }, { x: 0, duration: DRAG_SECONDS, ease: "power2.inOut" }, dragAt);
  tl.fromTo(fill, { scaleX: spec.from / spec.to }, { scaleX: 1, duration: DRAG_SECONDS, ease: "power2.inOut" }, dragAt);
  count(ctx, tipNum, spec.min, spec.max, dragAt, DRAG_SECONDS, 2);
  count(ctx, value, spec.min, spec.max, dragAt, DRAG_SECONDS, 2);

  tl.to(handle, { scale: 1, duration: 0.5, ease: "back.out(3)" }, dropAt);
  tl.to(tip, { opacity: 0, y: 4, duration: 0.25 }, dropAt + 0.15);
  tl.fromTo(value, { scale: 1 }, { scale: 1.18, duration: 0.14, yoyo: true, repeat: 1, ease: "power1.out" }, dropAt);
  return dropAt;
}

export function buildRules(ctx: Ctx) {
  const { tl } = ctx;
  const sheet = ctx.one(".sd-sheet");
  const rows = ctx.all(".sd-row");
  const head = ctx.one(".sd-head");
  const seg = ctx.one(".sd-seg");
  const segOn = ctx.one(".sd-seg-on");
  const chip = ctx.one("[data-chip='toggle']");
  const chipLit = ctx.one("[data-chip='toggle'] .sd-chip-lit");
  const chipTick = ctx.one("[data-chip='toggle'] .sd-chip-tick");
  const chipGlow = ctx.one("[data-chip='toggle'] .sd-glow");
  const save = ctx.one(".sd-save");
  const saveGlow = ctx.one(".sd-save .sd-glow");
  const saveA = ctx.one(".sd-save-a");
  const saveB = ctx.one(".sd-save-b");
  const footA = ctx.one(".sd-foot-a");
  const footB = ctx.one(".sd-foot-b");
  const stamp = ctx.one(".sd-stamp");
  const stampImg = ctx.one(".sd-stamp-img");
  const stampRing = ctx.one(".sd-stamp-ring");
  const pointer = createPointer(ctx, "you");

  sceneIn(ctx);
  tl.fromTo(head, { opacity: 0, y: -8 }, { opacity: 1, y: 0, duration: 0.5 }, 0.05);
  tl.fromTo(rows, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.5, stagger: 0.09, ease: "back.out(1.5)" }, 0.12);
  tl.fromTo(save, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.5 }, 0.5);

  tl.set(saveA, { opacity: 1 }, 0);
  tl.set(saveB, { opacity: 0 }, 0);
  tl.set(footA, { opacity: 1 }, 0);
  tl.set(footB, { opacity: 0 }, 0);
  tl.set(stamp, { opacity: 0 }, 0);
  tl.set(chipLit, { opacity: 0 }, 0);
  tl.set(chipTick, { opacity: 0, scale: 0.3 }, 0);

  pointer.show(0.9);

  const afterA = dragSlider(ctx, 0, RULE_ROWS.perCall, RULE_PER_CALL, 1.0, pointer, tl);
  const afterB = dragSlider(ctx, 1, RULE_ROWS.perDay, RULE_PER_DAY, afterA + 0.35, pointer, tl);

  const segAt = afterB + 0.4;
  const segTarget = ruleSegCenter(1);
  pointer.move(segAt, segTarget, 0.7);
  const segClick = segAt + 0.8;
  pointer.click(segClick);
  press(tl, seg, segClick, 0.97);
  tl.fromTo(segOn, { x: -RULE_SEG_W }, { x: 0, duration: 0.65, ease: "back.out(2.2)" }, segClick + 0.05);

  const chipAt = segClick + 0.5;
  pointer.move(chipAt, RULE_CHIP_ALLOW, 0.65);
  hover(tl, chip, chipGlow, chipAt + 0.4, -2);
  const chipClick = chipAt + 0.75;
  pointer.click(chipClick);
  press(tl, chip, chipClick, 0.93);
  tl.fromTo(chipLit, { opacity: 0 }, { opacity: 1, duration: 0.25 }, chipClick + 0.05);
  tl.fromTo(chipTick, { opacity: 0, scale: 0.3 }, { opacity: 1, scale: 1, duration: 0.45, ease: "back.out(3)" }, chipClick + 0.1);
  pulse(tl, chipGlow, chipClick + 0.1, 1.2);
  unhover(tl, chip, null, chipClick + 0.5);

  const saveAt = chipClick + 0.55;
  pointer.move(saveAt, RULE_SAVE, 0.7);
  hover(tl, save, saveGlow, saveAt + 0.45, -2);
  const saveClick = saveAt + 0.85;
  pointer.click(saveClick);
  press(tl, save, saveClick, 0.94);
  tl.to(saveA, { opacity: 0, duration: 0.15 }, saveClick + 0.1);
  tl.to(saveB, { opacity: 1, duration: 0.25 }, saveClick + 0.15);
  unhover(tl, save, saveGlow, saveClick + 0.4);
  pointer.hide(saveClick + 0.5);

  const stampAt = saveClick + 0.25;
  tl.set(stamp, { opacity: 1 }, stampAt);
  tl.fromTo(stampImg, { scale: 2.8, rotation: -26, opacity: 0, y: -22 }, { scale: 0.92, rotation: 0, opacity: 1, y: 0, duration: 0.24, ease: "power4.in" }, stampAt);
  tl.to(stampImg, { scale: 1, duration: 0.5, ease: "back.out(3.2)" }, stampAt + 0.24);
  tl.to(sheet, { y: 3, duration: 0.07, yoyo: true, repeat: 1, ease: "power1.out" }, stampAt + 0.24);
  tl.fromTo(stampRing, { scale: 0.5, opacity: 0.8 }, { scale: 1.9, opacity: 0, duration: 0.7, ease: "power2.out" }, stampAt + 0.24);
  burst(ctx, stampAt + 0.26, STAMP_POINT, "mix", 8);
  tl.to(footA, { opacity: 0, duration: 0.2 }, stampAt + 0.2);
  tl.to(footB, { opacity: 1, duration: 0.3 }, stampAt + 0.35);

  sceneOut(ctx, stampAt + 2.6);
}
