import type { Metadata } from "next";
import { BuiltOnQie } from "@/components/landing/built-on-qie";
import { FinalCta } from "@/components/landing/final-cta";
import { FiveIntegrations } from "@/components/landing/five-integrations";
import { Guardrails } from "@/components/landing/guardrails";
import { HowItWorks } from "@/components/landing/how-it-works";
import { LandingFooter } from "@/components/landing/landing-footer";
import { LandingHero } from "@/components/landing/landing-hero";
import { LiveFeed } from "@/components/landing/live-feed";
import { ArtMotion } from "@/components/landing/motion/art-motion";
import { CardMotion } from "@/components/landing/motion/card-motion";
import { SmoothScroll } from "@/components/landing/motion/smooth-scroll";
import { SiteHeader } from "@/components/landing/site-header";
import { BRAND } from "@/lib/brand";
import "@/components/landing/landing.css";
import "@/components/landing/landing-sections.css";
import "@/components/landing/landing-paper.css";
import "@/components/landing/landing-motion.css";
import "@/components/landing/step-demos.css";
import "@/components/landing/site-header.css";

export const metadata: Metadata = {
  title: {
    absolute: `${BRAND.name}: ${BRAND.tagline}`,
  },
  description: BRAND.description,
};

export default function LandingPage() {
  return (
    <>
      <main id="main" tabIndex={-1} className="relative outline-none">
        <SmoothScroll />
        <SiteHeader />
        <LandingHero />
        <HowItWorks />
        <FiveIntegrations />
        <Guardrails />
        <LiveFeed />
        <BuiltOnQie />
        <FinalCta />
        <ArtMotion />
        <CardMotion />
      </main>
      <LandingFooter />
    </>
  );
}
