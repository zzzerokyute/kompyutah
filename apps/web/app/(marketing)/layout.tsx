import { Caveat } from "next/font/google"

import { SiteJsonLd } from "@/components/marketing/site-json-ld"
import { MarketingShell } from "@/components/marketing/shell"
import { announcementBootScript } from "@/lib/announcement"

import "./marketing.css"
import "./landing-variants.css"

const caveat = Caveat({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-caveat",
})

export default function MarketingLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className={caveat.variable}>
      <script dangerouslySetInnerHTML={{ __html: announcementBootScript }} />
      <SiteJsonLd />
      <MarketingShell>{children}</MarketingShell>
    </div>
  )
}
