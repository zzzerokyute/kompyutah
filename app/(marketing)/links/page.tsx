import { ArrowLeft } from "lucide-react"
import Link from "next/link"

import { ContractAddressChip } from "@/components/marketing/contract-address-chip"
import { GITHUB_URL } from "@/lib/github-url"
import { pageMetadata } from "@/lib/site"

export const metadata = pageMetadata({
  title: "official links",
  description:
    "Official Kompyutah accounts, the Robinhood Chain contract, and contact. Any other link, airdrop, eligibility checker, or direct message is fake.",
  path: "/links",
})

const LINKS = [
  {
    label: "x (kompyutah)",
    note: "official",
    href: "https://x.com/getkompyutah",
    external: true,
  },
  {
    label: "x (dev)",
    note: "dev",
    href: "https://x.com/0xkyute",
    external: true,
  },
  {
    label: "github",
    note: "code",
    href: GITHUB_URL,
    external: true,
  },
  {
    label: "email",
    note: "contact",
    href: "mailto:contact@kompyutah.com",
    external: false,
  },
] as const

export default function LinksPage() {
  return (
    <section className="py-12 sm:py-16">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <Link
          href="/"
          className="mb-8 inline-flex items-center gap-1.5 font-mono text-xs text-[var(--fg-muted)] transition-colors hover:text-[var(--fg-ink)]"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          <span>back to kompyutah</span>
        </Link>

        <header className="max-w-2xl">
          <p className="font-mono text-[11px] tracking-wide text-[var(--accent-cobalt)] uppercase">
            official
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[var(--fg-ink)] sm:text-4xl">
            official links.
          </h1>
          <p className="mt-3 text-base leading-relaxed text-[var(--fg-muted)]">
            these are the only kompyutah accounts, the contract, and the inbox
            we use. any other link, airdrop, eligibility checker, or DM is fake.
            we never DM you.
          </p>
        </header>

        <ul className="mt-8 divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
          {LINKS.map((item) => (
            <li key={item.label}>
              <a
                href={item.href}
                {...(item.external
                  ? { target: "_blank", rel: "noopener noreferrer" }
                  : {})}
                className="flex items-baseline justify-between gap-4 py-3.5 text-sm transition-colors hover:text-[var(--accent-cobalt)]"
              >
                <span className="font-medium text-[var(--fg-ink)]">
                  {item.label}
                </span>
                <span className="truncate font-mono text-[11px] text-[var(--fg-muted)]">
                  {item.note}
                </span>
              </a>
            </li>
          ))}
        </ul>

        <div className="mt-8">
          <p className="font-mono text-[11px] tracking-wide text-[var(--fg-muted)] uppercase">
            robinhood chain
          </p>
          <div className="mt-3">
            <ContractAddressChip full />
          </div>
        </div>
      </div>
    </section>
  )
}
