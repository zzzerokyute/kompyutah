import { LandingPage } from "@/components/landing/landing-page"
import { agentConnectPrompt } from "@/lib/agent-prompt"
import {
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
  return <LandingPage variant="v1" prompt={agentConnectPrompt(siteOrigin())} />
}
