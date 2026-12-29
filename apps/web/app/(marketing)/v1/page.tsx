import { LandingPage } from "@/components/landing/landing-page"
import { agentConnectPrompt } from "@/lib/agent-prompt"
import { siteOrigin } from "@/lib/site"

export const metadata = {
  robots: { index: false, follow: false },
}

export default function Page() {
  return <LandingPage variant="v1" prompt={agentConnectPrompt(siteOrigin())} />
}
