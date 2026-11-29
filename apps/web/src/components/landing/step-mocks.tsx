import { Check, Copy } from "lucide-react";
import { stagger } from "./landing-section";

type GraphNode = {
  label: string;
  x: number;
  y: number;
};

const NODE_WIDTH = 124;
const NODE_HEIGHT = 32;

const GRAPH_NODES: readonly GraphNode[] = [
  { label: "Trigger", x: 12, y: 18 },
  { label: "x402 Payment", x: 168, y: 18 },
  { label: "QIE Wallet", x: 324, y: 18 },
  { label: "Condition", x: 168, y: 138 },
  { label: "Respond", x: 12, y: 138 },
];

const GRAPH_WIRES: readonly string[] = [
  "M136 34H168",
  "M292 34H324",
  "M386 50V94Q386 102 378 102H238Q230 102 230 110V138",
  "M168 154H136",
];

export function GraphMock() {
  return (
    <svg className="ln-graph" viewBox="0 0 460 190" aria-hidden="true" focusable="false">
      {GRAPH_WIRES.map((d) => (
        <path key={d} d={d} className="ln-graph-wire" pathLength={1} />
      ))}
      {GRAPH_NODES.map((node) => (
        <g key={node.label}>
          <rect
            x={node.x}
            y={node.y}
            width={NODE_WIDTH}
            height={NODE_HEIGHT}
            rx={NODE_HEIGHT / 2}
            className="ln-graph-node"
          />
          <circle cx={node.x + 16} cy={node.y + NODE_HEIGHT / 2} r={2.5} className="ln-graph-dot" />
          <text
            x={node.x + NODE_WIDTH / 2 + 5}
            y={node.y + NODE_HEIGHT / 2 + 0.5}
            textAnchor="middle"
            dominantBaseline="central"
            className="ln-graph-label"
          >
            {node.label}
          </text>
        </g>
      ))}
      <circle r={6} cx={0} cy={0} className="ln-graph-coin" />
    </svg>
  );
}

const PUBLISH_STEPS = [0, 1, 2, 3, 4, 5] as const;

export function PublishMock() {
  return (
    <div className="ln-sheet" aria-hidden="true">
      <div className="ln-sheet-head">
        <span className="ln-seal" />
        <span className="ln-sheet-title">Publish</span>
        <span className="ln-chip ln-chip-ok">
          <Check aria-hidden="true" strokeWidth={3} />
          Published
        </span>
      </div>
      <ol className="ln-sheet-steps">
        {PUBLISH_STEPS.map((step) => (
          <li key={step} />
        ))}
      </ol>
      <div className="ln-sheet-row">
        <span className="ln-mono ln-sheet-tool">wallet_insight</span>
        <span className="ln-chip ln-chip-line">0.01 QUSDC / call</span>
      </div>
      <div className="ln-code">
        <code>
          <strong>claude mcp add</strong> --transport http wallet-insight https://{"<host>"}/mcp --header
          &quot;Authorization: Bearer {"<key>"}&quot;
        </code>
        <span className="ln-code-copy">
          <Copy aria-hidden="true" />
          Copy
        </span>
      </div>
    </div>
  );
}

type PayStep = {
  from: string;
  to: string;
  label: string;
  chip: string;
  tone: "line" | "coin" | "ok";
  reverse?: boolean;
};

const PAY_STEPS: readonly PayStep[] = [
  { from: "Agent", to: "Tool", label: "tools/call", chip: "402", tone: "line" },
  { from: "Agent", to: "Gate", label: "signed intent", chip: "0.01 QUSDC", tone: "coin" },
  { from: "Agent", to: "Tool", label: "retry + payment", chip: "200 OK", tone: "ok", reverse: true },
];

export function PayMock() {
  return (
    <ol className="ln-pay" aria-hidden="true">
      {PAY_STEPS.map((step, index) => (
        <li key={step.label} className="ln-pay-row" style={stagger(index)}>
          <span className="ln-pay-end">{step.reverse ? step.to : step.from}</span>
          <span className="ln-pay-wire" data-reverse={step.reverse ? "true" : undefined}>
            <span className="ln-pay-label ln-mono">{step.label}</span>
            <span className="ln-pay-dot" />
          </span>
          <span className="ln-pay-end">{step.reverse ? step.from : step.to}</span>
          <span className={`ln-chip ln-chip-${step.tone}`}>{step.chip}</span>
        </li>
      ))}
    </ol>
  );
}

const SPARK = "M0 34L18 30L36 32L54 22L72 26L90 14L108 18L126 8L144 12L162 4";

export function MonitorMock() {
  return (
    <div className="ln-mon" aria-hidden="true">
      <div className="ln-mon-tiles">
        <div className="ln-mon-tile">
          <span className="ln-mono ln-mon-cap">Calls today</span>
          <span className="ln-serif-num">
            <span data-count="12" data-decimals="0">
              12
            </span>
          </span>
        </div>
        <div className="ln-mon-tile">
          <span className="ln-mono ln-mon-cap">Revenue</span>
          <span className="ln-serif-num">
            <span data-count="0.12" data-decimals="2">
              0.12
            </span>
            <small>QUSDC</small>
          </span>
        </div>
      </div>
      <svg className="ln-mon-spark" viewBox="0 0 162 40" preserveAspectRatio="none" focusable="false">
        <path d={SPARK} />
      </svg>
      <div className="ln-mon-call">
        <span className="ln-mono">09:42:18</span>
        <span className="ln-mon-agent">Research bot</span>
        <span className="ln-chip ln-chip-ok">
          <Check aria-hidden="true" strokeWidth={3} />
          Ok
        </span>
      </div>
    </div>
  );
}
