import { ArrowLeft } from "lucide-react"
import Link from "next/link"

export type LegalTab = "privacy" | "terms" | "refunds" | "disclaimer"

const TABS: readonly { id: LegalTab; label: string; href: string }[] = [
  { id: "privacy", label: "privacy", href: "/legal/privacy" },
  { id: "terms", label: "terms", href: "/legal/terms" },
  { id: "refunds", label: "refunds", href: "/legal/refunds" },
  { id: "disclaimer", label: "disclaimer", href: "/legal/disclaimer" },
]

export function LegalDoc({
  activeTab,
  filename,
  title,
  subtitle,
  lastUpdated,
  children,
}: {
  activeTab: LegalTab
  filename: string
  title: string
  subtitle: string
  lastUpdated: string
  children: React.ReactNode
}) {
  return (
    <section className="py-12 sm:py-16">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 font-mono text-xs text-[var(--fg-muted)] transition-colors hover:text-[var(--fg-ink)]"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            <span>back to kompyutah</span>
          </Link>

          <nav
            aria-label="Legal documents"
            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1"
          >
            {TABS.map((tab) => {
              const active = tab.id === activeTab
              return (
                <Link
                  key={tab.id}
                  href={tab.href}
                  aria-current={active ? "page" : undefined}
                  className={`rounded-full px-3 py-1 font-mono text-[11px] transition-colors ${
                    active
                      ? "bg-[var(--accent-cobalt)] font-medium text-white"
                      : "text-[var(--fg-muted)] hover:text-[var(--fg-ink)]"
                  }`}
                >
                  {tab.label}
                </Link>
              )
            })}
          </nav>
        </div>

        <div className="os-window overflow-hidden">
          <div className="os-titlebar flex items-center justify-between px-4 py-2.5">
            <div className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-[#ff5f57]" />
              <span className="size-2.5 rounded-full bg-[#febc2e]" />
              <span className="size-2.5 rounded-full bg-[#28c840]" />
            </div>
            <span className="font-mono text-[11px] text-[var(--fg-muted)]">
              {filename}
            </span>
            <span className="font-mono text-[10.5px] text-[var(--fg-muted)]">
              updated {lastUpdated}
            </span>
          </div>

          <article className="p-6 sm:p-10">
            <header className="border-b border-[var(--border-subtle)] pb-6">
              <h1 className="text-3xl font-semibold tracking-tight text-[var(--fg-ink)] sm:text-4xl">
                {title}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-[var(--fg-muted)]">
                {subtitle}
              </p>
            </header>

            <div className="mt-8 space-y-8 text-sm leading-relaxed text-[var(--fg-muted)] [&_h2]:mb-2.5 [&_h2]:text-base [&_h2]:font-semibold [&_h2]:tracking-tight [&_h2]:text-[var(--fg-ink)] [&_li]:ml-4 [&_li]:list-disc [&_strong]:font-medium [&_strong]:text-[var(--fg-ink)] [&_ul]:mt-2 [&_ul]:space-y-1.5">
              {children}
            </div>
          </article>
        </div>
      </div>
    </section>
  )
}
