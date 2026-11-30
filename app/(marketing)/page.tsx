import { Hero } from "@/components/marketing/hero"
import { Pricing } from "@/components/marketing/pricing"
import { Sandbox } from "@/components/marketing/sandbox"
import { Storyboard } from "@/components/marketing/storyboard"

export default function Page() {
  return (
    <>
      <Hero />
      <Sandbox />
      <Storyboard />
      <Pricing />
    </>
  )
}
