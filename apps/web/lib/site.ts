import type { Metadata } from "next"

import { env } from "@/env"
import { mcpEndpoint } from "@/lib/mcp-path"
import { ogSize } from "@/lib/og-card"
import { PRIVATE_PATH_PREFIXES, readSiteOrigin } from "@/lib/security-headers"

export { PRIVATE_PATH_PREFIXES }

export const SITE_NAME = "kompyutah"

export const SITE_TITLE =
  "Kompyutah: a persistent cloud desktop for your AI agent"

export const SITE_DESCRIPTION =
  "Give your AI agent its own Linux desktop in the cloud. It keeps files and logins, connects over one MCP endpoint, and you can watch it live in your browser."

export const PUBLIC_PATHS = [
  "/",
  "/docs",
  "/links",
  "/legal/privacy",
  "/legal/terms",
  "/legal/refunds",
  "/legal/disclaimer",
] as const

export function siteOrigin(): string {
  return readSiteOrigin({
    NEXT_PUBLIC_APP_URL: env.NEXT_PUBLIC_APP_URL,
    BETTER_AUTH_URL: process.env.BETTER_AUTH_URL,
  })
}

export function mcpUrl(): string {
  return mcpEndpoint(siteOrigin())
}

export function marketingMcpSnippet(endpoint: string): string {
  return JSON.stringify(
    {
      mcpServers: {
        kompyutah: {
          url: endpoint,
        },
      },
    },
    null,
    2
  )
}

export function absoluteUrl(path: string): string {
  return new URL(path, `${siteOrigin()}/`).toString()
}

export function rootMetadata(): Metadata {
  const origin = siteOrigin()

  return {
    metadataBase: new URL(origin),
    title: {
      default: SITE_TITLE,
      template: "%s | Kompyutah",
    },
    description: SITE_DESCRIPTION,
    applicationName: SITE_NAME,
    authors: [{ name: "Kompyutah", url: origin }],
    creator: "Kompyutah",
    robots: {
      index: true,
      follow: true,
    },
    openGraph: {
      type: "website",
      locale: "en_US",
      siteName: SITE_NAME,
      title: SITE_TITLE,
      description: SITE_DESCRIPTION,
      url: origin,
      images: [
        {
          url: "/opengraph-image",
          width: ogSize.width,
          height: ogSize.height,
          alt: SITE_TITLE,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: SITE_TITLE,
      description: SITE_DESCRIPTION,
      images: ["/twitter-image"],
    },
  }
}

export function pageMetadata(input: {
  title?: string
  absoluteTitle?: string
  description: string
  path: string
}): Metadata {
  return {
    title: input.absoluteTitle
      ? { absolute: input.absoluteTitle }
      : input.title,
    description: input.description,
    alternates: {
      canonical: input.path,
    },
    openGraph: {
      url: input.path,
      description: input.description,
      images: [
        {
          url: "/opengraph-image",
          width: ogSize.width,
          height: ogSize.height,
          alt: SITE_TITLE,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      description: input.description,
      images: ["/twitter-image"],
    },
  }
}

export const noIndexMetadata: Metadata = {
  robots: {
    index: false,
    follow: false,
  },
}
