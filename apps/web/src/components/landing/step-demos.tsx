import type { CSSProperties } from "react";
import Image from "next/image";
import type { LucideIcon } from "lucide-react";
import {
  ArrowLeftRight,
  ArrowUpRight,
  Check,
  CircleDollarSign,
  Globe,
  IdCard,
  Play,
  Receipt,
  ShieldCheck,
  Wallet,
  X,
} from "lucide-react";
import { DemoStage } from "./step-demo-stage";
import {
  BUILD_DROP_ORDER,
  BUILD_FLOW_PATH,
  BUILD_ITEM_H,
  BUILD_ITEM_W,
  BUILD_NODE_H,
  BUILD_NODE_W,
  BUILD_NODES,
  BUILD_PALETTE_X,
  BUILD_WIRES,
  CONNECT_HUB,
  CONNECT_TILE_H,
  CONNECT_TILE_W,
  CONNECT_TILES,
  EXEC_CARD_H,
  EXEC_CARD_W,
  EXEC_CARDS,
  EXEC_PANEL,
  RULE_PER_CALL,
  RULE_PER_DAY,
  RULE_ROWS,
  RULE_TRACK_W,
  RULE_TRACK_X,
  STAGE_H,
  STAGE_W,
  buildItemY,
  ruleHandleX,
  type RuleSlider,
} from "./step-demo-layout";

type Integration = { name: string; caption: string; Icon: LucideIcon };

const WALLET: Integration = { name: "QIE Wallet", caption: "signer", Icon: Wallet };
const QUSDC: Integration = { name: "QUSDC", caption: "token", Icon: CircleDollarSign };
const QIEDEX: Integration = { name: "QIEDEX", caption: "swaps", Icon: ArrowLeftRight };
const QIE_ID: Integration = { name: "QIE ID", caption: "identity", Icon: IdCard };
const HTTP_X402: Integration = { name: "HTTP and x402", caption: "paid API", Icon: Globe };

const INTEGRATIONS: readonly Integration[] = [WALLET, QUSDC, QIEDEX, QIE_ID, HTTP_X402];

function nodeIntegration(node: number): Integration | null {
  const drop = BUILD_DROP_ORDER.find((entry) => entry.node === node);
  return drop ? (INTEGRATIONS[drop.item] ?? null) : null;
}

function at(left: number, top: number, extra: CSSProperties = {}): CSSProperties {
  return { left, top, ...extra };
}

function Pointer({ id, who, agent = false }: { id: string; who: string; agent?: boolean }) {
  return (
    <>
      <i className="sd-dot sd-dot-2" data-dot={id} />
      <i className="sd-dot sd-dot-3" data-dot={id} />
      <i className="sd-dot sd-dot-4" data-dot={id} />
      <span className={`sd-cur${agent ? " sd-cur-agent" : ""}`} data-cur={id}>
        <i className="sd-ripple" />
        <svg viewBox="0 0 20 20" focusable="false">
          <path d="M3 2v14l4-3.5 3 6 2.5-1.2-2.9-5.8L15 11z" />
        </svg>
        <b>{who}</b>
      </span>
    </>
  );
}

function Seal({ className = "" }: { className?: string }) {
  return (
    <span className={`sd-seal ${className}`.trim()}>
      <svg viewBox="0 0 12 12" focusable="false">
        <path d="M6 0 7.3 4.7 12 6 7.3 7.3 6 12 4.7 7.3 0 6 4.7 4.7Z" />
      </svg>
    </span>
  );
}

type ArtName = "coin" | "scroll" | "seal";
const ART: Record<ArtName, { src: string; width: number; height: number }> = {
  coin: { src: "/landing/art/tiny-coin.webp", width: 640, height: 429 },
  scroll: { src: "/landing/art/tiny-scroll.webp", width: 640, height: 408 },
  seal: { src: "/landing/art/tiny-seal.webp", width: 640, height: 301 },
};

function Art({ art, className }: { art: ArtName; className: string }) {
  const image = ART[art];
  return (
    <Image className={`sd-art ${className}`} src={image.src} width={image.width} height={image.height} alt="" loading="lazy" decoding="async" unoptimized />
  );
}

export function ConnectDemo() {
  return (
    <DemoStage kind="connect">
      <Art art="coin" className="sd-art-br" />
      <div className="sd-canvas">
        <div className="sd-head">
          <span className="sd-title">Connections</span>
          <span className="sd-cap">
            <b className="sd-count" data-final="5">
              5
            </b>{" "}
            / 5 connected
          </span>
        </div>
        <i className="sd-hr" />
        {INTEGRATIONS.map(({ name, caption, Icon }, index) => {
          const spot = CONNECT_TILES[index];
          if (!spot) return null;
          return (
            <div key={name} className="sd-tile" data-tile style={at(spot.x, spot.y, { width: CONNECT_TILE_W, height: CONNECT_TILE_H })}>
              <span className="sd-lit" />
              <i className="sd-glow" />
              <span className="sd-medal">
                <Icon aria-hidden="true" strokeWidth={1.6} />
              </span>
              <small className="sd-tcap">{caption}</small>
              <b className="sd-tname">{name}</b>
              <span className="sd-pill">
                <span className="sd-pill-off">Connect</span>
                <span className="sd-pill-on">
                  <Check aria-hidden="true" strokeWidth={3} />
                  Connected
                </span>
              </span>
              <span className="sd-seal-dot">
                <Seal />
              </span>
            </div>
          );
        })}
        <div className="sd-hub" style={at(CONNECT_HUB.x, CONNECT_HUB.y, { width: CONNECT_TILE_W, height: CONNECT_TILE_H })}>
          <i className="sd-glow" />
          <span className="sd-hub-off">
            <small>workspace</small>
            <b>Waiting for platforms</b>
          </span>
          <span className="sd-hub-on">
            <Seal className="sd-seal-lg" />
            <b>Ready for your agent</b>
            <small>MCP and x402</small>
          </span>
        </div>
        <span className="sd-bar">
          <i className="sd-bar-fill" />
          <i className="sd-bar-tick" style={{ left: "20%" }} />
          <i className="sd-bar-tick" style={{ left: "40%" }} />
          <i className="sd-bar-tick" style={{ left: "60%" }} />
          <i className="sd-bar-tick" style={{ left: "80%" }} />
        </span>
        <Pointer id="you" who="You" />
      </div>
    </DemoStage>
  );
}

const NODE_CAPTIONS = ["signer", "verify", "swap", "pay", "respond"] as const;

export function DesignDemo() {
  return (
    <DemoStage kind="build">
      <Art art="scroll" className="sd-art-tl" />
      <div className="sd-canvas">
        <div className="sd-pal" style={at(10, 10, { width: 124, height: 300 })}>
          <b className="sd-ptitle">Blocks</b>
          <small className="sd-pcap">drag to place</small>
        </div>
        {INTEGRATIONS.map(({ name, Icon }, index) => (
          <div key={name} className="sd-item" data-item={index} style={at(BUILD_PALETTE_X, buildItemY(index), { width: BUILD_ITEM_W, height: BUILD_ITEM_H })}>
            <span className="sd-ico">
              <Icon aria-hidden="true" strokeWidth={1.7} />
            </span>
            <span className="sd-iname">{name}</span>
            <span className="sd-used">
              <Check aria-hidden="true" strokeWidth={3} />
            </span>
          </div>
        ))}

        <div className="sd-flow" style={at(144, 10, { width: 306, height: 300 })} />
        <svg className="sd-wires" viewBox={`0 0 ${STAGE_W} ${STAGE_H}`} focusable="false">
          {BUILD_WIRES.map((d) => (
            <path key={d} d={d} pathLength={1} className="sd-wire" data-wire />
          ))}
          <path d={BUILD_FLOW_PATH} className="sd-flowpath" />
        </svg>
        {BUILD_NODES.map((spot, index) => {
          const item = nodeIntegration(index);
          return (
            <div key={`${spot.x}-${spot.y}`} className="sd-node" data-node={index} style={at(spot.x, spot.y, { width: BUILD_NODE_W, height: BUILD_NODE_H })}>
              <i className="sd-glow" />
              <span className="sd-slot">{item ? "drop a block" : "Receipt"}</span>
              <span className="sd-fill">
                {item ? (
                  <>
                    <span className="sd-ico">
                      <item.Icon aria-hidden="true" strokeWidth={1.7} />
                    </span>
                    <span className="sd-ntext">
                      <b>{item.name}</b>
                      <small>{NODE_CAPTIONS[index]}</small>
                    </span>
                  </>
                ) : (
                  <>
                    <span className="sd-ico sd-ico-seal">
                      <Receipt aria-hidden="true" strokeWidth={1.7} />
                    </span>
                    <span className="sd-ntext">
                      <b>Receipt</b>
                      <small>
                        <span className="sd-recv" data-final="0.20">
                          0.20
                        </span>{" "}
                        QUSDC
                      </small>
                    </span>
                  </>
                )}
              </span>
            </div>
          );
        })}
        {INTEGRATIONS.map(({ name, Icon }, index) => (
          <div key={`ghost-${name}`} className="sd-item sd-ghost" data-ghost={index} style={{ width: BUILD_ITEM_W, height: BUILD_ITEM_H }}>
            <span className="sd-ico">
              <Icon aria-hidden="true" strokeWidth={1.7} />
            </span>
            <span className="sd-iname">{name}</span>
          </div>
        ))}
        <span className="sd-ready">
          <Seal />
          Action ready
        </span>
        <span className="sd-coin" />
        <span className="sd-coin" />
        <span className="sd-coin" />
        <Pointer id="you" who="You" />
      </div>
    </DemoStage>
  );
}

function SliderRow({ label, spec, top, finalText }: { label: string; spec: RuleSlider; top: number; finalText: string }) {
  return (
    <div className="sd-row" style={{ top: top - 16 }}>
      <span className="sd-rlabel">{label}</span>
      <span className="sd-track" style={{ left: RULE_TRACK_X, width: RULE_TRACK_W }}>
        <i className="sd-tfill" style={{ width: `${spec.to * 100}%` }} />
      </span>
      <span className="sd-handle" style={{ left: ruleHandleX(spec.to) - 11 }}>
        <i className="sd-hknob" />
        <span className="sd-tip">
          <b className="sd-tip-num" data-final={finalText}>
            {finalText}
          </b>
        </span>
      </span>
      <span className="sd-rval">
        <b className="sd-rval-num" data-final={finalText}>
          {finalText}
        </b>
        <small>QUSDC</small>
      </span>
    </div>
  );
}

export function RulesDemo() {
  return (
    <DemoStage kind="rules">
      <Art art="scroll" className="sd-art-tr" />
      <div className="sd-canvas">
        <div className="sd-sheet">
          <div className="sd-head">
            <span className="sd-title">Agent permissions</span>
            <span className="sd-cap">policy v1</span>
          </div>
          <i className="sd-hr" />

          <SliderRow label="Per call" spec={RULE_PER_CALL} top={RULE_ROWS.perCall} finalText="0.05" />
          <SliderRow label="Per day" spec={RULE_PER_DAY} top={RULE_ROWS.perDay} finalText="0.10" />

          <div className="sd-row" style={{ top: RULE_ROWS.expiry - 16 }}>
            <span className="sd-rlabel">Expires</span>
            <span className="sd-seg" style={{ left: RULE_TRACK_X, width: RULE_TRACK_W }}>
              <i className="sd-seg-on" />
              <span className="sd-seg-opt">1 day</span>
              <span className="sd-seg-opt">7 days</span>
              <span className="sd-seg-opt">30 days</span>
            </span>
          </div>

          <div className="sd-row" style={{ top: RULE_ROWS.allow - 16 }}>
            <span className="sd-rlabel">Allowlist</span>
            <span className="sd-chip sd-chip-on" style={{ left: 150, width: 78 }}>
              <Check aria-hidden="true" strokeWidth={3} />
              QIEDEX
            </span>
            <span className="sd-chip" data-chip="toggle" style={{ left: 236, width: 110 }}>
              <i className="sd-glow" />
              <i className="sd-chip-lit" />
              <Check className="sd-chip-tick" aria-hidden="true" strokeWidth={3} />
              0x91AF…3C0D
            </span>
            <span className="sd-chip" style={{ left: 354, width: 74 }}>
              x402 API
            </span>
          </div>

          <span className="sd-save" style={at(24, 265, { width: 118, height: 34 })}>
            <i className="sd-glow" />
            <span className="sd-save-a">Save rules</span>
            <span className="sd-save-b">
              <Check aria-hidden="true" strokeWidth={3} />
              Saved
            </span>
          </span>
          <span className="sd-foot">
            <span className="sd-foot-a">Applies to every call</span>
            <span className="sd-foot-b">Rules saved</span>
          </span>
          <span className="sd-stamp">
            <i className="sd-stamp-ring" />
            <Image
              className="sd-stamp-img"
              src={ART.seal.src}
              width={ART.seal.width}
              height={ART.seal.height}
              alt=""
              loading="lazy"
              decoding="async"
              unoptimized
            />
          </span>
        </div>
        <Pointer id="you" who="You" />
      </div>
    </DemoStage>
  );
}

type Request = {
  name: string;
  args: string;
  tx: string;
  dest: string;
  DestIcon: LucideIcon;
};

const REQUESTS: readonly Request[] = [
  { name: "swap_to_qie", args: "0.05 QUSDC to WQIE", tx: "tx 0x8F29…A01C", dest: QIEDEX.name, DestIcon: QIEDEX.Icon },
  { name: "pay_invoice", args: "0.20 QUSDC to 0x91AF…3C0D", tx: "tx 0x5A71…B3E2", dest: "0x91AF…3C0D", DestIcon: WALLET.Icon },
];

export function ExecuteDemo() {
  return (
    <DemoStage kind="execute">
      <Art art="coin" className="sd-art-bl" />
      <div className="sd-canvas">
        {REQUESTS.map((request, index) => {
          const spot = EXEC_CARDS[index];
          if (!spot) return null;
          const Dest = request.DestIcon;
          return (
            <div key={request.name} className="sd-req" data-req={index} style={at(spot.x, spot.y, { width: EXEC_CARD_W, height: EXEC_CARD_H })}>
              <b className="sd-rname">{request.name}</b>
              <small className="sd-rsub">
                <span className="sd-sub-a">{request.args}</span>
                <span className="sd-sub-b">
                  {request.tx}
                  <ArrowUpRight aria-hidden="true" strokeWidth={2} />
                </span>
              </small>
              <span className="sd-status">
                <span className="sd-st sd-st-ready">ready</span>
                <span className="sd-st sd-st-ok">
                  <Check aria-hidden="true" strokeWidth={3} />
                  executed
                </span>
                <span className="sd-st sd-st-wait">
                  <em />
                  pending_approval
                </span>
              </span>
              <span className="sd-call">
                <i className="sd-glow" />
                <Play aria-hidden="true" fill="currentColor" strokeWidth={0} />
                Call
              </span>
              <span className="sd-lane" />
              <span className="sd-gate">
                <i className="sd-glow" />
                <ShieldCheck aria-hidden="true" strokeWidth={1.8} />
                <span className="sd-gate-ok">
                  <Check aria-hidden="true" strokeWidth={3} />
                </span>
                <span className="sd-gate-block">
                  <X aria-hidden="true" strokeWidth={3} />
                </span>
              </span>
              <span className="sd-dest">
                <i className="sd-glow" />
                <Dest aria-hidden="true" strokeWidth={1.7} />
                {request.dest}
              </span>
            </div>
          );
        })}
        <span className="sd-coin" data-coin="0" />
        <span className="sd-coin" data-coin="1" />

        <div className="sd-panel" style={at(EXEC_PANEL.x, EXEC_PANEL.y, { width: EXEC_CARD_W, height: 96 })}>
          <span className="sd-p-empty">
            <small>approvals appear here</small>
          </span>
          <span className="sd-p-ask">
            <b>Approve payment?</b>
            <small>0.20 QUSDC is over the 0.05 per-call cap</small>
            <span className="sd-deny">Deny</span>
            <span className="sd-approve">
              <i className="sd-glow" />
              <Check aria-hidden="true" strokeWidth={3} />
              Approve
            </span>
            <span className="sd-approved">
              <Seal className="sd-seal-lg" />
              <em>approved</em>
            </span>
          </span>
          <span className="sd-p-rcpt">
            <span className="sd-ico sd-ico-seal">
              <Receipt aria-hidden="true" strokeWidth={1.7} />
            </span>
            <b>Receipt</b>
            <small>
              paid{" "}
              <span className="sd-rcpt-amount" data-final="0.20">
                0.20
              </span>{" "}
              QUSDC to 0x91AF…3C0D
            </small>
            <small>tx 0x5A71…B3E2 · within your rules</small>
            <Seal className="sd-seal-lg" />
          </span>
        </div>
        <Pointer id="agent" who="Agent" agent />
        <Pointer id="you" who="You" />
      </div>
    </DemoStage>
  );
}
