"use client"

import { motion } from "motion/react"
import Link from "next/link"

import { DoodlePad } from "@/components/marketing/doodle-pad"
import {
  Reveal,
  StaggerGroup,
  StaggerItem,
} from "@/components/marketing/motion-primitives"
import { CONNECT_LINKS, CONTACT_EMAIL } from "@/lib/official-links"
import { SECURITY_POLICY_URL } from "@/lib/security-txt"

type FooterLink = { label: string; href: string; external?: boolean }

const COLUMNS: {
  title: string
  color: string
  links: FooterLink[]
}[] = [
  {
    title: "PRODUCT",
    color: "text-[var(--accent-pen)]",
    links: [
      { label: "how it works", href: "/#how-it-works" },
      { label: "sandbox", href: "/#sandbox" },
      { label: "live view", href: "/#live-view" },
      { label: "pricing", href: "/#pricing" },
      { label: "faq", href: "/#faq" },
    ],
  },
  {
    title: "DOCS",
    color: "text-k-success",
    links: [{ label: "docs", href: "/docs" }],
  },
  {
    title: "LEGAL",
    color: "text-k-orange",
    links: [
      { label: "privacy", href: "/legal/privacy" },
      { label: "terms", href: "/legal/terms" },
      { label: "refunds", href: "/legal/refunds" },
      { label: "disclaimer", href: "/legal/disclaimer" },
      { label: "security", href: SECURITY_POLICY_URL, external: true },
    ],
  },
  {
    title: "CONNECT",
    color: "text-[var(--accent-pen)]",
    links: [
      { label: "official links", href: "/links" },
      { label: "contact", href: `mailto:${CONTACT_EMAIL}` },
      ...CONNECT_LINKS.map((item) => ({
        label: item.label,
        href: item.href,
        external: item.external,
      })),
    ],
  },
]

export function SiteFooter({ inkMode = false }: { inkMode?: boolean }) {
  return (
    <footer
      id="footer"
      className="relative overflow-hidden border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] pt-14 pb-7"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(135deg,#EDF4FF8C_0%,transparent_38%,#FEEA3D26_62%,#A2C7FF26_100%)] opacity-70"
      />

      <div className="relative mx-auto w-full max-w-7xl px-4 md:px-8">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:gap-14">
          <Reveal className="flex flex-col gap-2">
            <span className="text-2xl leading-none font-medium tracking-[-0.03em] text-[var(--fg-ink)]">
              kompyutah
            </span>
            <span className="font-mono text-[11px] leading-normal text-[var(--fg-muted)]">
              a persistent cloud desktop for your ai agent
            </span>
            <span className="font-mono text-[11px] leading-normal text-[var(--accent-cobalt)]">
              ( ˶ˆᗜˆ˵ ) · made for agents who hate naps
            </span>
            <div className="mt-3">
              <DoodlePad inkMode={inkMode} />
            </div>
          </Reveal>

          <StaggerGroup
            stagger={0.06}
            className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-4 lg:gap-10"
          >
            {COLUMNS.map((column) => (
              <StaggerItem key={column.title}>
                <nav
                  aria-label={column.title.toLowerCase()}
                  className="flex flex-col gap-[9px]"
                >
                  <h3
                    className={`font-mono text-[10px] leading-none font-medium tracking-[0.02em] ${column.color}`}
                  >
                    {column.title}
                  </h3>
                  {column.links.map((link) => (
                    <Link
                      key={link.label}
                      href={link.href}
                      {...(link.external
                        ? { target: "_blank", rel: "noopener noreferrer" }
                        : {})}
                      className="text-xs leading-normal text-[var(--fg-muted)] transition-all hover:translate-x-0.5 hover:text-[var(--fg-ink)]"
                    >
                      {link.label}
                    </Link>
                  ))}
                </nav>
              </StaggerItem>
            ))}
          </StaggerGroup>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
          className="mt-11 flex flex-col gap-1.5"
        >
          <p className="max-w-[1000px] font-mono text-[10px] leading-[1.4] text-[var(--fg-muted)]">
            *each kompyutah desktop runs in its own isolated virtual machine.
            you can watch, pause, or restore it anytime.
          </p>
          <Link
            href="/legal/disclaimer"
            className="font-mono text-[11px] leading-normal text-[var(--accent-cobalt)] transition-opacity hover:opacity-75 hover:underline"
          >
            read full disclaimer →
          </Link>
        </motion.div>

        <div className="mt-6 h-px w-full bg-[var(--border-subtle)]" />

        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="font-mono text-[10px] leading-normal text-[var(--fg-muted)] opacity-70">
            © 2026 kompyutah labs · there is no $KOMP airdrop
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 font-mono text-[10px] leading-normal text-[var(--fg-muted)]">
            <Link
              href="/legal/terms"
              className="transition-colors hover:text-[var(--fg-ink)]"
            >
              terms
            </Link>
            <Link
              href="/legal/privacy"
              className="transition-colors hover:text-[var(--fg-ink)]"
            >
              privacy
            </Link>
            <Link
              href="/legal/refunds"
              className="transition-colors hover:text-[var(--fg-ink)]"
            >
              refunds
            </Link>
            <Link
              href="/links"
              className="transition-colors hover:text-[var(--fg-ink)]"
            >
              official links
            </Link>
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="transition-colors hover:text-[var(--fg-ink)]"
            >
              {CONTACT_EMAIL}
            </a>
          </div>
        </div>
      </div>
    </footer>
  )
}
