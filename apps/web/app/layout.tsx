import { Geist_Mono, Inter } from "next/font/google"

import "./globals.css"
import "./(marketing)/marketing.css"
import { MaintenanceNotice } from "@/components/maintenance-notice"
import { Providers } from "@/components/providers"
import { ThemeProvider } from "@/components/theme-provider"
import { rootMetadata } from "@/lib/site"
import { cn } from "@/lib/utils"

export const metadata = rootMetadata()

const inter = Inter({ subsets: ["latin"], variable: "--font-sans" })

const fontMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
})

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn(
        "antialiased",
        fontMono.variable,
        "font-sans",
        inter.variable
      )}
    >
      <body>
        <ThemeProvider>
          <MaintenanceNotice />
          <Providers>{children}</Providers>
        </ThemeProvider>
      </body>
    </html>
  )
}
