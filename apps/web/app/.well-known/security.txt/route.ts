import { securityTxtResponse } from "@/lib/security-txt"
import { siteOrigin } from "@/lib/site"

export function GET() {
  return securityTxtResponse(siteOrigin())
}
