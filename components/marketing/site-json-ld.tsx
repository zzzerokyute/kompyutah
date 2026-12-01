import { SITE_DESCRIPTION, absoluteUrl, siteOrigin } from "@/lib/site"

export function SiteJsonLd() {
  const origin = siteOrigin()
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        name: "Kompyutah",
        url: origin,
        email: "hello@kompyutah.dev",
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
