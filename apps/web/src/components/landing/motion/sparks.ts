import { gsap } from "./gsap";

const SPARK_SECONDS = 1.25;
const COOLDOWN_MS = 700;

type SparkKind = "star" | "coin" | "mix";

export type Sparks = {
  burst: (host: HTMLElement, x: number, y: number, kind?: SparkKind, count?: number) => void;
  dispose: () => void;
};

export function createSparks(): Sparks {
  const live = new Set<HTMLElement>();
  let last = 0;

  const burst: Sparks["burst"] = (host, x, y, kind = "mix", count = 6) => {
    const now = performance.now();
    if (now - last < COOLDOWN_MS) return;
    last = now;

    for (let i = 0; i < count; i++) {
      const spark = document.createElement("span");
      const coin = kind === "coin" || (kind === "mix" && i % 2 === 1);
      spark.className = `ln-spark ${coin ? "ln-spark-coin" : "ln-spark-star"}`;
      spark.setAttribute("aria-hidden", "true");
      host.appendChild(spark);
      live.add(spark);

      const side = i % 2 === 0 ? -1 : 1;
      const spread = 26 + ((i * 17) % 46);
      gsap.fromTo(
        spark,
        { x, y, scale: 0.4, opacity: 1, rotation: 0 },
        {
          x: x + side * spread,
          y: y - (52 + ((i * 23) % 64)),
          scale: coin ? 0.9 : 1.25,
          rotation: side * (60 + i * 25),
          opacity: 0,
          duration: SPARK_SECONDS,
          delay: i * 0.04,
          ease: "power2.out",
          onComplete: () => {
            live.delete(spark);
            spark.remove();
          },
        },
      );
    }
  };

  const dispose = () => {
    live.forEach((spark) => {
      gsap.killTweensOf(spark);
      spark.remove();
    });
    live.clear();
  };

  return { burst, dispose };
}
