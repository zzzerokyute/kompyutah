import { KomiLanding } from "@/components/landing/komi-landing"

export function LandingPage({
  prompt,
  mcpUrl,
}: {
  prompt: string
  mcpUrl: string
}) {
  return <KomiLanding prompt={prompt} mcpUrl={mcpUrl} />
}
