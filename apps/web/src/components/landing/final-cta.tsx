import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Tiny } from "./art";
import { LedgerTexture } from "./ledger-texture";
import { CtaMotion } from "./motion/cta-motion";

export function FinalCta() {
  return (
    <CtaMotion>
      <LedgerTexture />
      <Tiny art="coin" width={170} rotate={-10} position={{ left: "8%", top: "24%" }} depth={22} speed={30} keep />
      <Tiny art="seal" width={190} rotate={9} position={{ right: "7%", top: "20%" }} depth={26} speed={-34} delay={-4} keep />
      <Tiny art="scroll" width={150} rotate={-6} position={{ right: "24%", bottom: "9%" }} depth={16} speed={20} delay={-2} />
      <div className="ln-cta-in">
        <h2 id="start-title" className="ln-cta-title">
          <span>Connect your finance.</span>
          <span>Empower your AI.</span>
        </h2>
        <div className="ln-cta-actions">
          <span className="ln-magnet">
            <span className="ln-magnet-in">
              <Button asChild size="lg">
                <Link href="/studio">Open Studio</Link>
              </Button>
            </span>
          </span>
          <span className="ln-magnet">
            <span className="ln-magnet-in">
              <Button asChild size="lg" variant="outline">
                <Link href="/monitor">Monitor</Link>
              </Button>
            </span>
          </span>
        </div>
      </div>
    </CtaMotion>
  );
}
