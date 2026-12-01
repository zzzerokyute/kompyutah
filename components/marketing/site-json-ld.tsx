import { SITE_DESCRIPTION, absoluteUrl, mcpUrl, siteOrigin } from "@/lib/site"

export function SiteJsonLd() {
  const origin = siteOrigin()
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        name: "Kompyutah",
        url: origin,
        email: "contact@kompyutah.com",
        logo: absoluteUrl("/apple-icon"),
      },
      {
        "@type": "SoftwareApplication",
        name: "Kompyutah",
        applicationCategory: "DeveloperApplication",
        operatingSystem: "Web",
        url: origin,
        description: SITE_DESCRIPTION,
        offers: [
          {
            "@type": "Offer",
            name: "Personal",
            price: "19",
            priceCurrency: "USD",
            description: "One persistent cloud desktop, billed monthly.",
          },
          {
            "@type": "Offer",
            name: "Team",
            price: "39",
            priceCurrency: "USD",
            description:
              "One persistent cloud desktop per seat, billed monthly.",
          },
        ],
      },
      {
        "@type": "WebAPI",
        name: "Kompyutah MCP",
        url: mcpUrl(),
        documentation: absoluteUrl("/docs"),
        description: "OAuth-protected MCP endpoint for a Kompyutah desktop.",
      },
    ],
  }

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(data).replace(/</g, "\\u003c"),
      }}
    />
  )
}
