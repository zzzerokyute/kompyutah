import { Caveat } from "next/font/google"

import { SiteJsonLd } from "@/components/marketing/site-json-ld"
import { MarketingShell } from "@/components/marketing/shell"

import "./marketing.css"

const caveat = Caveat({
  subsets: ["latin"],
  weight: ["500", "700"],
  variable: "--font-caveat",
})

export default function MarketingLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className={caveat.variable}>
      <SiteJsonLd />
      <MarketingShell>{children}</MarketingShell>
    </div>
  )
}
