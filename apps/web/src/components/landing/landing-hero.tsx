import type { CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import { LEDGER_VOCABULARY } from "@/components/ledger/vocabulary";
import { BRAND } from "@/lib/brand";
import { LedgerField } from "./ledger-field";
import { PoweredMarquee } from "./powered-marquee";
import { stagger } from "./landing-section";
import { StageFrame } from "./stage-frame";

type ObjectVars = CSSProperties & Record<`--${string}`, string>;

type HeroObject = {
  id: string;
  key: "robot" | "mcp" | "qie" | "x402";
  width: number;
  height: number;
  x: number;
  y: number;
  tilt: number;
  vars: ObjectVars;
  depth: number;
  spin: number;
};

const SOURCE_WIDTH = 2172;
const SOURCE_HEIGHT = 724;

type Motion = {
  ix: number;
  iy: number;
  ir: number;
  delay: number;
  fy: number;
  fr: number;
  dur: number;
  offset: number;
};

function motion({ ix, iy, ir, delay, fy, fr, dur, offset }: Motion): ObjectVars {
  return {
    "--ix": `${ix}px`,
    "--iy": `${iy}px`,
    "--ir": `${ir}deg`,
    "--id": `${delay}s`,
    "--fy": `${fy}px`,
    "--fr": `${fr}deg`,
    "--fd": `${dur}s`,
    "--fl": `${offset}s`,
  };
}

// Positions are in the 2172 x 724 sheet space. The four pieces sit on an arch (outer pair low, inner pair high).
const OBJECTS: readonly HeroObject[] = [
  {
    id: "robot",
    key: "robot",
    width: 400,
    height: 372,
    x: 110,
    y: 235,
    tilt: -5,
    depth: 12,
    spin: -12,
    vars: motion({ ix: -120, iy: 110, ir: -26, delay: 0.05, fy: 6, fr: 1.2, dur: 8, offset: -1 }),
  },
  {
    id: "mcp",
    key: "mcp",
    width: 340,
    height: 315,
    x: 590,
    y: 70,
    tilt: -3,
    depth: 16,
    spin: -8,
    vars: motion({ ix: -70, iy: 120, ir: -18, delay: 0.17, fy: 7, fr: 1.6, dur: 7.5, offset: -3 }),
  },
  {
    id: "qie",
    key: "qie",
    width: 370,
    height: 333,
    x: 1130,
    y: 48,
    tilt: 3,
    depth: 20,
    spin: 8,
    vars: motion({ ix: 70, iy: 130, ir: 16, delay: 0.29, fy: 5, fr: 0.8, dur: 9, offset: -5 }),
  },
  {
    id: "x402",
    key: "x402",
    width: 370,
    height: 373,
    x: 1650,
    y: 215,
    tilt: 6,
    depth: 14,
    spin: 12,
    vars: motion({ ix: 120, iy: 110, ir: 22, delay: 0.41, fy: 7, fr: 2, dur: 8.5, offset: -2 }),
  },
];

const GAP = 1.1;

function spread(start: number, size: number, center: number): number {
  return center + (start + size / 2 - center) * GAP - size / 2;
}

function objectStyle(object: HeroObject): ObjectVars {
  const x = spread(object.x, object.width, SOURCE_WIDTH / 2);
  const y = spread(object.y, object.height, SOURCE_HEIGHT / 2);
  return {
    left: `${(x / SOURCE_WIDTH) * 100}%`,
    top: `${(y / SOURCE_HEIGHT) * 100}%`,
    width: `${(object.width / SOURCE_WIDTH) * 100}%`,
    "--mask": `url(/landing/art/hero-${object.key}.webp)`,
    ...object.vars,
  };
}

export function LandingHero() {
  return (
    <StageFrame>
      <LedgerField items={LEDGER_VOCABULARY} />

      <div className="ln-main">
        <div className="ln-art" aria-hidden="true">
          <div className="ln-art-in">
            <div className="ln-hand ln-hand-l" data-hand="-1">
              <span className="ln-hand-drift">
                <Image
                  src="/landing/art/hero-hand-left.webp"
                  width={933}
                  height={629}
                  alt=""
                  unoptimized
                  priority
                />
              </span>
            </div>
            <div className="ln-hand ln-hand-r" data-hand="1">
              <span className="ln-hand-drift">
                <Image
                  src="/landing/art/hero-hand-right.webp"
                  width={914}
                  height={582}
                  alt=""
                  unoptimized
                  priority
                />
              </span>
            </div>
            <div className="ln-cluster">
              {OBJECTS.map((object) => (
                <div
                  key={object.id}
                  className={`ln-obj ln-obj-${object.key}`}
                  data-obj={object.key}
                  data-depth={object.depth}
                  data-spin={object.spin}
                  style={objectStyle(object)}
                >
                  <div className="ln-obj-float">
                    <span className="ln-obj-shadow" />
                    <span
                      className="ln-obj-pose"
                      style={object.tilt === 0 ? undefined : { rotate: `${object.tilt}deg` }}
                    >
                      <span className="ln-obj-tilt">
                        <span className="ln-obj-micro">
                          <Image
                            src={`/landing/art/hero-${object.key}.webp`}
                            width={object.width}
                            height={object.height}
                            alt=""
                            unoptimized
                            loading="eager"
                          />
                          <span className="ln-obj-glare">
                            <span className="ln-obj-spot" />
                          </span>
                        </span>
                      </span>
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <p className="ln-abs ln-eyebrow">{`// ${BRAND.tagline.toUpperCase()}`}</p>
        <h1 className="ln-h1">
          {BRAND.heroHeadline.map((line, index) => (
            <span key={line} className="ln-line">
              <span className="ln-line-in" style={stagger(index)}>
                {line}
              </span>
            </span>
          ))}
        </h1>
        <p className="ln-sub">
          Build visually. Connect through MCP. Authorize with QIE. Monetize with x402.
        </p>
        <Link className="ln-abs ln-cta" href="/studio">
          <i />
          Open Studio
        </Link>
      </div>

      <div className="ln-foot">
        <PoweredMarquee />
      </div>
    </StageFrame>
  );
}
