import { Faq } from "@/components/marketing/faq"
import { Hero } from "@/components/marketing/hero"
import { Pricing } from "@/components/marketing/pricing"
import { Sandbox } from "@/components/marketing/sandbox"
import { Storyboard } from "@/components/marketing/storyboard"
import { ThesisNote } from "@/components/marketing/thesis-note"
import { WorkflowsGrid } from "@/components/marketing/workflows-grid"

export default function Page() {
  return (
    <>
      <Hero />
      <Sandbox />
      <Storyboard />
      <ThesisNote />
      <WorkflowsGrid />
      <Pricing />
      <Faq />
    </>
  )
}
