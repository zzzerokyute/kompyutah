import { Faq } from "@/components/marketing/faq"
import { Hero } from "@/components/marketing/hero"
import { Pricing } from "@/components/marketing/pricing"
import { Sandbox } from "@/components/marketing/sandbox"
import { Storyboard } from "@/components/marketing/storyboard"
import { ThesisNote } from "@/components/marketing/thesis-note"
import { WorkflowsGrid } from "@/components/marketing/workflows-grid"
import { agentConnectPrompt } from "@/lib/agent-prompt"
import {
  marketingMcpSnippet,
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
  const endpoint = mcpUrl()
  const snippet = marketingMcpSnippet(endpoint)

  return (
    <>
      <Hero
        snippet={snippet}
        endpoint={endpoint}
        prompt={agentConnectPrompt(siteOrigin())}
      />
      <Sandbox />
      <Storyboard snippet={snippet} endpoint={endpoint} />
      <ThesisNote />
      <WorkflowsGrid />
      <Pricing />
      <Faq />
    </>
  )
}
