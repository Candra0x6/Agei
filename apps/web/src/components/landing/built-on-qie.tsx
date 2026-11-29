import { cn } from "@/lib/utils/cn";
import { Deco, Tiny } from "./art";
import { LandingSection } from "./landing-section";
import { MARKS } from "./powered-marquee";

export function BuiltOnQie() {
  return (
    <LandingSection
      id="built"
      decor={
        <>
          <Deco art="built" speed={38} float={14} delay={-3} />
          <Tiny art="seal" width={136} rotate={8} position={{ right: "4%", bottom: "34px" }} depth={18} speed={-22} delay={-5} />
        </>
      }
      eyebrow="// BUILT ON QIE"
      title="Built on QIE."
      line="Wallet, DEX, identity and QUSDC, over MCP and x402."
    >
      <ul className="ln-built" data-reveal-group="pop">
        {MARKS.map(({ label, Icon, tone }) => (
          <li key={label} className={cn("ln-built-mark", `ln-mark-${tone}`)} data-reveal>
            <Icon aria-hidden="true" strokeWidth={1.6} />
            <span>{label}</span>
          </li>
        ))}
      </ul>
    </LandingSection>
  );
}
