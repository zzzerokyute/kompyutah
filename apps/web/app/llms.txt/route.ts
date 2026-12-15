import { llmsTxtResponse } from "@/lib/mcp-clients"
import { siteOrigin } from "@/lib/site"

export function GET() {
  return llmsTxtResponse(siteOrigin())
}
