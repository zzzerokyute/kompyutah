import { Hero } from "@/components/landing/hero"
import { CtaSection } from "@/components/landing/t9-cta"
import { CompareSection } from "@/components/landing/t4-compare"
import { CrewSection } from "@/components/landing/t2-crew"
import { DemoReelSection } from "@/components/landing/t1-demo-reel"
import { FaqSection } from "@/components/landing/t8-faq"
import { FeaturesSection } from "@/components/landing/t3-features"
import { PricingSection } from "@/components/landing/t7-pricing"
import { TerminalSection } from "@/components/landing/t6-terminal"
import { WorkflowsSection } from "@/components/landing/t5-workflows"

export type LandingVariant = "v1" | "v2" | "v3"

export function LandingPage({
  variant,
  prompt,
}: {
  variant: LandingVariant
  prompt: string
}) {
  return (
    <div data-landing-variant={variant}>
      <Hero prompt={prompt} />
      <DemoReelSection />
      <CrewSection />
      <FeaturesSection />
      <CompareSection />
      <WorkflowsSection />
      <TerminalSection />
      <PricingSection />
      <FaqSection />
      <CtaSection prompt={prompt} />
    </div>
  )
}
