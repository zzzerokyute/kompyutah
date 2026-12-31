import { LandingPage } from "@/components/landing/landing-page"
import { agentConnectPrompt } from "@/lib/agent-prompt"
import {
  mcpUrl,
  pageMetadata,
  siteOrigin,
  SITE_DESCRIPTION,
  SITE_TITLE,
} from "@/lib/site"

export const metadata = pageMetadata({
  absoluteTitle: SITE_TITLE,
  description: SITE_DESCRIPTION,
  path: "/",
})

export default function Page() {
  return (
    <LandingPage prompt={agentConnectPrompt(siteOrigin())} mcpUrl={mcpUrl()} />
  )
}
