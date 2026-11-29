import {
  EXEC_APPROVE,
  EXEC_CARDS,
  EXEC_GATE_X,
  EXEC_LANE_FROM,
  EXEC_LANE_TO,
  EXEC_LANE_Y,
  EXEC_PANEL,
  execCallCenter,
} from "./step-demo-layout";
import { burst, count, createPointer, hover, press, pulse, sceneIn, sceneOut, unhover, type Ctx, type Tl } from "./step-demo-rig";

const COIN_ONE_SECONDS = 1.1;
const COIN_BLOCKED_SECONDS = 0.6;
const COIN_RESUME_SECONDS = 1;
const COIN_WAIT_X = EXEC_GATE_X - 40;

type Card = {
  root: HTMLElement;
  call: Element;
  callGlow: Element | null;
  gateOk: Element;
  gateBlock: Element;
  gate: Element;
  gateGlow: Element;
  dest: Element;
  destGlow: Element;
  stReady: Element;
  stOk: Element;
  stWait: Element;
  subA: Element;
  subB: Element;
  coin: Element;
};

function readCard(ctx: Ctx, index: number): Card | null {
  const root = ctx.all(`[data-req="${index}"]`)[0];
  const coin = ctx.all(`[data-coin="${index}"]`)[0];
  if (!root || !coin) return null;
  const find = (selector: string) => root.querySelector(selector);
  const call = find(".sd-call");
  const gate = find(".sd-gate");
  const gateOk = find(".sd-gate-ok");
  const gateBlock = find(".sd-gate-block");
  const gateGlow = find(".sd-gate > .sd-glow");
  const dest = find(".sd-dest");
  const destGlow = find(".sd-dest > .sd-glow");
  const stReady = find(".sd-st-ready");
  const stOk = find(".sd-st-ok");
  const stWait = find(".sd-st-wait");
  const subA = find(".sd-sub-a");
  const subB = find(".sd-sub-b");
  if (!call || !gate || !gateOk || !gateBlock || !gateGlow || !dest || !destGlow || !stReady || !stOk || !stWait || !subA || !subB) return null;
  return { root, call, callGlow: call.querySelector(".sd-glow"), gate, gateOk, gateBlock, gateGlow, dest, destGlow, stReady, stOk, stWait, subA, subB, coin };
}

function settle(tl: Tl, card: Card, at: number) {
  tl.to(card.stWait, { opacity: 0, duration: 0.2 }, at);
  tl.to(card.stReady, { opacity: 0, duration: 0.2 }, at);
  tl.fromTo(card.stOk, { opacity: 0, scale: 0.7 }, { opacity: 1, scale: 1, duration: 0.5, ease: "back.out(3)" }, at + 0.05);
  tl.to(card.subA, { opacity: 0, duration: 0.2 }, at);
  tl.to(card.subB, { opacity: 1, duration: 0.4 }, at + 0.15);
}

export function buildExecute(ctx: Ctx) {
  const { tl } = ctx;
  const cards = [readCard(ctx, 0), readCard(ctx, 1)];
  const [first, second] = cards;
  if (!first || !second) throw new Error("step demo: execute cards missing");
  const panel = ctx.one(".sd-panel");
  const pEmpty = ctx.one(".sd-p-empty");
  const pAsk = ctx.one(".sd-p-ask");
  const pReceipt = ctx.one(".sd-p-rcpt");
  const approve = ctx.one(".sd-approve");
  const approveGlow = ctx.one(".sd-approve .sd-glow");
  const approved = ctx.one(".sd-approved");
  const receiptSeal = ctx.one(".sd-p-rcpt .sd-seal");
  const receiptAmount = ctx.one(".sd-rcpt-amount");
  const agent = createPointer(ctx, "agent");
  const you = createPointer(ctx, "you");

  sceneIn(ctx);
  tl.fromTo(
    [first.root, second.root, panel],
    { opacity: 0, y: 16 },
    { opacity: 1, y: 0, duration: 0.55, stagger: 0.09, ease: "back.out(1.5)" },
    0.1,
  );

  cards.forEach((card, index) => {
    if (!card) return;
    tl.set(card.coin, { x: EXEC_LANE_FROM, y: laneY(index), opacity: 0, scale: 1 }, 0);
    tl.set(card.stReady, { opacity: 1 }, 0);
    tl.set([card.stOk, card.stWait, card.subB, card.gateOk, card.gateBlock], { opacity: 0 }, 0);
    tl.set(card.subA, { opacity: 1 }, 0);
  });
  tl.set(pEmpty, { opacity: 1 }, 0);
  tl.set([pAsk, pReceipt], { opacity: 0 }, 0);
  tl.set(approved, { opacity: 0 }, 0);
  tl.set(receiptSeal, { opacity: 0, scale: 2.4 }, 0);

  agent.show(0.8);

  const clickOne = 2.1;
  agent.move(clickOne - 1, execCallCenter(0), 0.9);
  hover(tl, first.call, first.callGlow, clickOne - 0.3, -1);
  agent.click(clickOne);
  press(tl, first.call, clickOne, 0.9);
  const goOne = clickOne + 0.12;
  tl.to(first.coin, { opacity: 1, duration: 0.12 }, goOne);
  tl.to(first.coin, { x: EXEC_LANE_TO, duration: COIN_ONE_SECONDS, ease: "power1.inOut" }, goOne);
  const gateOne = goOne + COIN_ONE_SECONDS * ((EXEC_GATE_X - EXEC_LANE_FROM) / (EXEC_LANE_TO - EXEC_LANE_FROM));
  tl.fromTo(first.gateOk, { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 0.4, ease: "back.out(3)" }, gateOne);
  pulse(tl, first.gateGlow, gateOne, 1.5);
  const arriveOne = goOne + COIN_ONE_SECONDS;
  tl.to(first.coin, { opacity: 0, scale: 0.4, duration: 0.2 }, arriveOne);
  pulse(tl, first.destGlow, arriveOne, 1.14);
  settle(tl, first, arriveOne + 0.05);
  burst(ctx, arriveOne + 0.05, { x: EXEC_LANE_TO + 30, y: laneY(0) }, "coin", 5);
  unhover(tl, first.call, first.callGlow, arriveOne);

  const clickTwo = arriveOne + 1.4;
  agent.move(clickTwo - 1.05, execCallCenter(1), 0.9);
  hover(tl, second.call, second.callGlow, clickTwo - 0.3, -1);
  agent.click(clickTwo);
  press(tl, second.call, clickTwo, 0.9);
  const goTwo = clickTwo + 0.12;
  tl.to(second.coin, { opacity: 1, duration: 0.12 }, goTwo);
  tl.to(second.coin, { x: EXEC_GATE_X - 14, duration: COIN_BLOCKED_SECONDS, ease: "power2.in" }, goTwo);
  const hitAt = goTwo + COIN_BLOCKED_SECONDS;
  tl.fromTo(second.gateBlock, { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 0.3, ease: "back.out(3)" }, hitAt);
  pulse(tl, second.gateGlow, hitAt, 1.6);
  tl.fromTo(second.gate, { x: 0 }, { x: 3, duration: 0.05, yoyo: true, repeat: 5, ease: "none" }, hitAt);
  tl.to(second.gate, { x: 0, duration: 0.05 }, hitAt + 0.35);
  tl.to(second.coin, { x: COIN_WAIT_X, duration: 0.6, ease: "back.out(2.6)" }, hitAt + 0.02);
  tl.to(second.stReady, { opacity: 0, duration: 0.2 }, hitAt + 0.1);
  tl.fromTo(second.stWait, { opacity: 0, scale: 0.7 }, { opacity: 1, scale: 1, duration: 0.5, ease: "back.out(3)" }, hitAt + 0.15);
  unhover(tl, second.call, second.callGlow, hitAt);
  agent.hide(hitAt + 0.5);

  const askAt = hitAt + 0.7;
  tl.to(pEmpty, { opacity: 0, duration: 0.25 }, askAt);
  tl.fromTo(pAsk, { opacity: 0, y: 14, scale: 0.97 }, { opacity: 1, y: 0, scale: 1, duration: 0.6, ease: "back.out(2)" }, askAt + 0.1);

  const youAt = askAt + 0.8;
  you.show(youAt);
  you.move(youAt + 0.1, EXEC_APPROVE, 0.85);
  hover(tl, approve, approveGlow, youAt + 0.7, -1);
  const approveClick = youAt + 1.1;
  you.click(approveClick);
  press(tl, approve, approveClick, 0.92);
  tl.to(approveGlow, { opacity: 0, duration: 0.2 }, approveClick + 0.1);

  const stampAt = approveClick + 0.15;
  tl.set(approved, { opacity: 1 }, stampAt);
  tl.fromTo(approved, { scale: 1.9, rotation: -22 }, { scale: 0.92, rotation: -8, duration: 0.24, ease: "power4.in" }, stampAt);
  tl.to(approved, { scale: 1, duration: 0.45, ease: "back.out(3)" }, stampAt + 0.24);
  tl.to(panel, { y: 3, duration: 0.07, yoyo: true, repeat: 1, ease: "power1.out" }, stampAt + 0.24);
  burst(ctx, stampAt + 0.26, { x: EXEC_APPROVE.x - 30, y: EXEC_PANEL.y + 40 }, "star", 6);
  you.hide(stampAt + 0.5);

  const receiptAt = stampAt + 1.1;
  tl.to(approved, { opacity: 0, duration: 0.2 }, receiptAt - 0.1);
  tl.to(pAsk, { opacity: 0, duration: 0.25 }, receiptAt - 0.1);
  tl.fromTo(pReceipt, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.55, ease: "back.out(2)" }, receiptAt);
  count(ctx, receiptAmount, 0, 0.2, receiptAt + 0.15, 0.7, 2);
  tl.fromTo(receiptSeal, { opacity: 0, scale: 2.4, rotation: -24 }, { opacity: 1, scale: 1, rotation: 0, duration: 0.5, ease: "back.out(3)" }, receiptAt + 0.35);

  const resumeAt = receiptAt - 0.05;
  tl.to(second.gateBlock, { opacity: 0, duration: 0.2 }, resumeAt);
  tl.fromTo(second.gateOk, { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 0.4, ease: "back.out(3)" }, resumeAt + 0.3);
  pulse(tl, second.gateGlow, resumeAt + 0.3, 1.5);
  tl.to(second.coin, { x: EXEC_LANE_TO, duration: COIN_RESUME_SECONDS, ease: "power1.inOut" }, resumeAt);
  const arriveTwo = resumeAt + COIN_RESUME_SECONDS;
  tl.to(second.coin, { opacity: 0, scale: 0.4, duration: 0.2 }, arriveTwo);
  pulse(tl, second.destGlow, arriveTwo, 1.14);
  settle(tl, second, arriveTwo + 0.05);
  burst(ctx, arriveTwo + 0.1, { x: EXEC_LANE_TO + 30, y: laneY(1) }, "mix", 7);

  sceneOut(ctx, arriveTwo + 2.2);
}

function laneY(index: number): number {
  return (EXEC_CARDS[index]?.y ?? 0) + EXEC_LANE_Y;
}
