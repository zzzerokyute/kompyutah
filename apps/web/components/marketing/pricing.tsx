"use client"

import { Check } from "lucide-react"
import { motion } from "motion/react"
import Link from "next/link"

import {
  Reveal,
  SPRING_SNAPPY,
  SpringHover,
  SpringTap,
  StaggerGroup,
  StaggerItem,
} from "@/components/marketing/motion-primitives"
import { useMarketingSession } from "@/components/marketing/shell"
import { DESKTOP_IDLE_MINUTES } from "@kompyutah/desktop"
import { GITHUB_URL } from "@/lib/github-url"

type Plan = {
  id: string
  name: string
  price: string
  cadence: string
  note: string
  blurb: string
  featuresPrefix: string
  features: readonly string[]
  cta: string
  href: string
  signedInCta: string
  signedInHref: string
  primary: boolean
  locked: boolean
}

const PLANS: readonly Plan[] = [
  {
    id: "free",
    name: "free",
    price: "$0",
    cadence: "free forever, no card needed",
    note: "",
    blurb: "try a persistent cloud desktop for your agent.",
    featuresPrefix: "includes",
    features: [
      `1 persistent cloud desktop that pauses after ${DESKTOP_IDLE_MINUTES} minutes idle`,
      "1000 mcp tool calls per day",
      "1 snapshot",
      "live view in your browser, and take over anytime",
      "7-day audit log",
    ],
    cta: "start free",
    href: "/auth/sign-up",
    signedInCta: "open desktop",
    signedInHref: "/desktop",
    primary: false,
    locked: false,
  },
  {
    id: "personal",
    name: "personal",
    price: "74,000",
    cadence: "$KOMP per month",
    note: "15% off the $19/mo card rate. tax is added at card checkout.",
    blurb: "for daily agent work. pay by card or with $KOMP.",
    featuresPrefix: "everything in free, plus",
    features: [
      "1 cloud desktop with 2 cpu, 1.5 gb ram, and 8 gb disk",
      "unlimited mcp tool calls per day",
      "10 snapshots",
      "live view in your browser, and take over anytime",
      "30-day audit log",
    ],
    cta: "sign in to upgrade",
    href: "/auth/sign-in?redirectTo=%2Fsettings%2Fbilling",
    signedInCta: "upgrade to personal",
    signedInHref: "/settings/billing",
    primary: true,
    locked: false,
  },
  {
    id: "team",
    name: "team",
    price: "$39",
    cadence: "per seat, per month, planned",
    note: "",
    blurb: "one desktop per member, with shared watch. not available yet.",
    featuresPrefix: "everything in personal, plus",
    features: [
      "1 persistent cloud desktop per team member",
      "shared live view and admin handoff",
      "25 snapshots per desktop",
      "unlimited mcp calls and role controls",
      "90-day audit log and team workspaces",
    ],
    cta: "coming later",
    href: "/auth/sign-up",
    signedInCta: "coming later",
    signedInHref: "/organization/billing",
    primary: false,
    locked: true,
  },
]

export function Pricing() {
  const { isSignedIn } = useMarketingSession()
  return (
    <section id="pricing" className="py-20">
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        <div className="sky-backdrop relative overflow-hidden rounded-3xl border border-[var(--border-subtle)] px-4 pt-14 pb-10 shadow-lg sm:px-8 sm:pt-16 sm:pb-12">
          <Reveal className="mb-12 text-center">
            <span className="pill-badge border-white/50 bg-white/95 text-[#374151]">
              pricing
            </span>
            <h2 className="mt-4 text-3xl font-semibold tracking-tight text-white drop-shadow-xs sm:text-4xl">
              start free
            </h2>
            <p className="mt-2.5 text-base text-white/90">
              free is open now. personal is $19 a month by card, plus tax, or
              74,000 $KOMP. team is coming later.
            </p>
          </Reveal>

          <StaggerGroup
            stagger={0.07}
            className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-3"
          >
            {PLANS.map((plan) => {
              const card = (
                <div
                  className={`os-window relative flex h-full w-full flex-col justify-between overflow-visible ${
                    plan.primary
                      ? "border-[var(--accent-cobalt)]/70 shadow-[var(--window-shadow-raised)]"
                      : ""
                  }`}
                >
                  {plan.primary && !plan.locked ? (
                    <div className="pointer-events-none absolute -top-3 left-1/2 z-20 -translate-x-1/2 rounded-full border border-[#1a4eb8] bg-gradient-to-b from-[#6ca3ff] to-[#2b6ce6] px-3 py-0.5 font-mono text-[10.5px] font-medium text-white shadow-sm">
                      popular
                    </div>
                  ) : null}
                  {plan.locked ? (
                    <div className="pointer-events-none absolute -top-3 left-1/2 z-20 -translate-x-1/2 rounded-full border border-white/40 bg-white/95 px-3 py-0.5 font-mono text-[10.5px] font-medium text-[#374151] shadow-sm">
                      coming later
                    </div>
                  ) : null}

                  <div>
                    <div className="os-titlebar-aqua flex items-center justify-between rounded-t-[11px] px-3.5 py-2">
                      <div className="flex items-center gap-1.5">
                        <span className="size-2.5 rounded-full bg-[#ff5f57]" />
                        <span className="size-2.5 rounded-full bg-[#febc2e]" />
                        <span className="size-2.5 rounded-full bg-[#28c840]" />
                      </div>
                      <span className="font-mono text-[10px] text-[var(--fg-muted)]">
                        {plan.name}.plan
                      </span>
                    </div>

                    <div
                      className={`px-6 pt-6 pb-5 text-center ${plan.locked ? "pointer-events-none blur-[6px] select-none" : ""}`}
                      aria-hidden={plan.locked || undefined}
                    >
                      <h3 className="text-2xl font-semibold tracking-tight text-[var(--fg-ink)]">
                        {plan.name}
                      </h3>
                      <p className="mt-1 text-sm text-[var(--fg-muted)]">
                        {plan.blurb}
                      </p>
                      {plan.note ? (
                        <p className="mt-0.5 font-mono text-[11px] text-[var(--fg-muted)]">
                          {plan.note}
                        </p>
                      ) : null}

                      <div className="relative mt-6">
                        <div
                          className={
                            plan.locked ? "blur-2xl select-none" : undefined
                          }
                        >
                          <div className="text-5xl font-semibold tracking-tight text-[var(--fg-ink)] tabular-nums">
                            {plan.price}
                          </div>
                          <div className="mt-1.5 font-mono text-[11px] text-[var(--fg-muted)]">
                            {plan.cadence}
                          </div>
                        </div>
                        {plan.locked ? (
                          <div
                            className="absolute inset-0 bg-[var(--bg-paper)]/70"
                            aria-hidden
                          />
                        ) : null}
                      </div>

                      <div className="mt-6">
                        {plan.locked ? (
                          <span className="btn-paper inline-flex items-center justify-center px-8 py-2.5 text-base font-medium">
                            coming later
                          </span>
                        ) : (
                          <SpringTap className="inline-block">
                            <Link
                              href={isSignedIn ? plan.signedInHref : plan.href}
                              className={`${plan.primary ? "btn-aqua" : "btn-paper"} inline-flex items-center justify-center px-8 py-2.5 text-base font-medium`}
                            >
                              {isSignedIn ? plan.signedInCta : plan.cta}
                            </Link>
                          </SpringTap>
                        )}
                      </div>
                    </div>
                  </div>

                  <div
                    className={`border-t border-[var(--border-subtle)] px-6 pt-4 pb-6 ${plan.locked ? "pointer-events-none blur-[6px] select-none" : ""}`}
                    aria-hidden={plan.locked || undefined}
                  >
                    <p className="mb-3 font-mono text-[11px] text-[var(--fg-muted)]">
                      {plan.featuresPrefix}
                    </p>
                    <ul className="space-y-2.5 text-xs text-[var(--fg-ink)] sm:text-[13px]">
                      {plan.features.map((feature) => (
                        <li key={feature} className="flex items-start gap-2.5">
                          <Check
                            className={`mt-0.5 size-3.5 shrink-0 ${
                              plan.primary
                                ? "text-[var(--accent-cobalt)]"
                                : "text-[var(--fg-muted)]"
                            }`}
                            aria-hidden
                          />
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )

              return (
                <StaggerItem key={plan.id} className="flex">
                  {plan.locked ? (
                    card
                  ) : (
                    <SpringHover className="flex w-full">{card}</SpringHover>
                  )}
                </StaggerItem>
              )
            })}
          </StaggerGroup>

          {/* Dark Terminal Custom/Self-Hosted Banner */}
          <Reveal delay={0.12} y={20}>
            <div className="mt-8 overflow-hidden rounded-2xl border border-white/15 bg-[#14161a] text-[#f2f1ec] shadow-xl">
              <div className="flex items-center gap-1.5 border-b border-white/10 px-4 py-2">
                <span className="size-2.5 rounded-full bg-[#ff5f57]" />
                <span className="size-2.5 rounded-full bg-[#febc2e]" />
                <span className="size-2.5 rounded-full bg-[#28c840]" />
              </div>

              <div className="flex flex-col items-start justify-between gap-6 p-6 sm:flex-row sm:items-center sm:px-8 sm:py-7">
                <div className="max-w-lg space-y-2">
                  <h3 className="font-mono text-base font-medium tracking-tight text-white sm:text-lg">
                    &lt; need something custom? &gt;
                  </h3>
                  <p className="font-mono text-xs leading-relaxed text-[#a1a1aa]">
                    need a bigger desktop, a private network, or help running
                    kompyutah on your own machines? reach out and we&apos;ll get
                    you set up.
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-3">
                  <motion.a
                    href={GITHUB_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Kompyutah on GitHub"
                    whileHover={{ y: -2, scale: 1.06 }}
                    whileTap={{ scale: 0.94 }}
                    transition={SPRING_SNAPPY}
                    className="inline-flex size-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-[#d4d4d8] transition-colors hover:bg-white/15 hover:text-white"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="size-4 fill-current"
                      aria-hidden="true"
                    >
                      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
                    </svg>
                  </motion.a>
                  <motion.a
                    href="mailto:contact@kompyutah.com"
                    whileHover={{ y: -2, scale: 1.02 }}
                    whileTap={{ scale: 0.96 }}
                    transition={SPRING_SNAPPY}
                    className="inline-flex items-center rounded-full bg-white px-5 py-2 font-mono text-xs font-medium text-[#14161a] shadow-sm"
                  >
                    reach out to us
                  </motion.a>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  )
}
