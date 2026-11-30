import type { Metadata } from "next"
import { Caveat } from "next/font/google"

import { MarketingShell } from "@/components/marketing/shell"

import "./marketing.css"

export const metadata: Metadata = {
  title: "kompyutah — a persistent cloud desktop for your ai agent",
  description:
    "Give each person a persistent cloud desktop driven through one MCP endpoint, watched and controlled live in the browser over VNC.",
}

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
      <MarketingShell>{children}</MarketingShell>
    </div>
  )
}
