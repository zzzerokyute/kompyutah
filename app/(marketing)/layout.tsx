import {
  Architects_Daughter,
  Caveat,
  Courier_Prime,
  Patrick_Hand,
} from "next/font/google"

import { MarketingShell } from "@/components/marketing/shell"

import "./marketing.css"

export const metadata = {
  title: "Kompyutah // Cloud Agent Desktop Environment",
}

const architects = Architects_Daughter({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-architects",
})

const patrick = Patrick_Hand({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-patrick",
})

const caveat = Caveat({
  subsets: ["latin"],
  variable: "--font-caveat",
})

const courier = Courier_Prime({
  weight: ["400", "700"],
  style: ["normal", "italic"],
  subsets: ["latin"],
  variable: "--font-courier",
})

export default function MarketingLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div
      className={`${architects.variable} ${patrick.variable} ${caveat.variable} ${courier.variable}`}
    >
      <MarketingShell>{children}</MarketingShell>
    </div>
  )
}
