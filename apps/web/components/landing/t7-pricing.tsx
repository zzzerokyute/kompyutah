"use client"

import { Check } from "lucide-react"
import { motion } from "motion/react"
import Link from "next/link"

import {
  StaggerGroup,
  StaggerItem,
} from "@/components/marketing/motion-primitives"
import { Draggable } from "@/components/marketing/sticker-drag"
import { useMarketingSession } from "@/components/marketing/shell"
import {
  ChromeStar,
  FloatDeco,
  Orbit,
  PixelSticker,
  SectionDots,
  SectionHead,
  Shine,
  Stamp,
  Tape,
} from "@/components/landing/section-bits"
import { DESKTOP_IDLE_MINUTES } from "@kompyutah/desktop"

type Plan = {
  id: string
  name: string
  price: string
  period: string
  note: string
  desc: string
  featuresPrefix: string
  features: readonly string[]
  cta: string
  href: string
  signedInCta: string
  signedInHref: string
  card: string
  rule: string
  check: string
  ctaClass: string
  popular?: boolean
  locked?: boolean
}

const PLANS: readonly Plan[] = [
  {
    id: "free",
    name: "free",
    price: "$0",
    period: "free forever, no card needed",
    note: "",
    desc: "try a persistent cloud desktop for your agent.",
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
    card: "bg-[var(--k-aqua-top)] border-[var(--k-aqua-mid)]",
    rule: "bg-[var(--k-aqua-mid)]",
    check: "text-k-success",
    ctaClass:
      "border-[#626262] bg-[linear-gradient(180deg,var(--k-silver-1)_0%,var(--k-silver-2)_42%,var(--k-silver-3)_100%)] text-k-ink shadow-[0_10px_24px_#0000001F,inset_0_1px_1px_#FFFFFFCC]",
  },
  {
    id: "personal",
    name: "personal",
    price: "74,000",
    period: "$KOMP per month",
    note: "15% off the $19/mo card rate. tax is added at card checkout.",
    desc: "for daily agent work. pay by card or with $KOMP.",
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
    card: "bg-[linear-gradient(180deg,var(--k-aqua-top)_0%,var(--k-aqua-mid)_35%,var(--k-aqua-bot)_100%)] border-k-deep-blue",
    rule: "bg-[#8DB7F5]",
    check: "text-k-deep-blue",
    ctaClass:
      "border-[#626262] bg-[linear-gradient(180deg,var(--k-silver-1)_0%,var(--k-silver-2)_42%,var(--k-silver-3)_100%)] text-k-ink shadow-[0_10px_24px_#0000001F,inset_0_1px_1px_#FFFFFFCC]",
    popular: true,
  },
  {
    id: "team",
    name: "team",
    price: "$39",
    period: "per seat, per month, planned",
    note: "",
    desc: "one desktop per member, with shared watch. not available yet.",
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
    card: "bg-[var(--k-highlight-soft)] border-k-highlight",
    rule: "bg-k-highlight",
    check: "text-k-success",
    ctaClass:
      "border-[#626262] bg-[linear-gradient(180deg,var(--k-silver-1)_0%,var(--k-silver-2)_42%,var(--k-silver-3)_100%)] text-k-ink shadow-[0_10px_24px_#0000001F,inset_0_1px_1px_#FFFFFFCC]",
    locked: true,
  },
]

export function PricingSection() {
  const { isSignedIn } = useMarketingSession()

  return (
    <section
      id="pricing"
      className="relative overflow-hidden bg-[linear-gradient(135deg,var(--k-aqua-top)_0%,var(--bg-paper)_45%,var(--k-cream-warm)_100%)] landing-section"
    >
      <SectionDots />
      <img
        aria-hidden
        src="/assets/landing/silhouette.jpeg"
        alt=""
        className="pointer-events-none absolute -top-[70px] right-2 hidden h-[354px] w-[400px] rotate-[3deg] object-cover opacity-[0.14] mix-blend-multiply lg:block"
      />

      <div className="landing-container relative">
        <SectionHead
          pill="♡ PRICING ♡"
          pillClass="border-k-orange bg-k-orange text-white"
          title="start free"
          sub="free is open now. personal is $19 a month by card, plus tax, or 74,000 $KOMP. team is coming later."
          subExtra="personal is 74,000 $KOMP per month · 15% off the $19/mo card rate ♪"
          metaA="free forever · no card needed (^_^)"
        />

        <div className="landing-head-gap relative">
          <Draggable
            ariaHidden
            className="absolute top-[110px] right-[4%] z-30 hidden h-6 rotate-2 items-center rounded-full border border-k-orange bg-k-orange px-2.5 font-mono text-[10px] leading-none whitespace-nowrap text-white shadow-[0_2px_2px_#0000001F] lg:flex"
          >
            (^_^) no card for free
          </Draggable>
          <Draggable
            ariaHidden
            className="absolute bottom-[22%] -left-4 z-30 hidden size-[52px] rotate-[-4deg] items-center justify-center rounded-full border border-k-orange bg-k-orange font-mono text-base leading-none text-white shadow-[0_2px_2px_#0000001F] lg:flex"
          >
            ♪
          </Draggable>
          <FloatDeco className="top-1/2 -left-4 hidden lg:block" duration={7}>
            <Stamp
              label="★ LIVE"
              color="var(--k-orange)"
              className="-rotate-4"
            />
          </FloatDeco>
          <FloatDeco
            className="top-12 -right-3 hidden lg:block"
            delay={0.9}
            duration={6.5}
          >
            <PixelSticker kind="heart" className="rotate-[5deg]" />
          </FloatDeco>
          <ChromeStar
            size={24}
            className="absolute -top-3 left-2 hidden lg:block"
          />
          <ChromeStar
            size={20}
            className="absolute top-56 -right-2 hidden lg:block"
          />
          <Orbit
            color="var(--k-blue)"
            className="-bottom-5 left-4 hidden md:block"
          />
          <Tape
            className="top-1 left-10 -rotate-[8deg]"
            color="var(--k-highlight)"
          />
          <Tape
            className="top-1 right-10 rotate-[8deg]"
            color="var(--k-aqua-mid)"
          />

          <StaggerGroup
            stagger={0.09}
            className="grid items-stretch gap-5 md:grid-cols-3"
          >
            {PLANS.map((plan) => (
              <StaggerItem key={plan.id} className="h-full">
                <motion.article
                  whileHover={plan.locked ? undefined : { y: -5 }}
                  transition={{ type: "spring", stiffness: 320, damping: 24 }}
                  className={`flex h-full flex-col rounded-lg border p-[22px] shadow-[0_4px_12px_#00000014] ${
                    plan.card
                  } ${plan.popular ? "border-2" : ""}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] leading-none text-k-ink/50">
                      {plan.name}
                    </span>
                    {plan.popular ? (
                      <span className="flex h-7 items-center rounded-full border border-k-deep-blue bg-[linear-gradient(180deg,var(--k-aqua-top)_0%,var(--k-aqua-2)_18%,var(--k-aqua-mid)_50%,var(--k-aqua-4)_80%,var(--k-aqua-bot)_100%)] px-3 text-[13px] leading-none font-medium tracking-[-0.32px] whitespace-nowrap text-k-ink">
                        popular
                      </span>
                    ) : null}
                    {plan.locked ? (
                      <span className="flex h-7 items-center rounded-full border border-k-highlight bg-k-surface px-3 text-[13px] leading-none font-medium tracking-[-0.32px] whitespace-nowrap text-k-ink">
                        coming later
                      </span>
                    ) : null}
                  </div>
                  <div
                    className={`flex flex-1 flex-col gap-[11px] ${
                      plan.locked
                        ? "pointer-events-none blur-[6px] select-none"
                        : ""
                    }`}
                    aria-hidden={plan.locked || undefined}
                  >
                    <div className="flex flex-wrap items-end gap-1.5">
                      <span className="text-[32px] leading-[1.1] font-medium tracking-[-0.03em] text-k-ink">
                        {plan.price}
                      </span>
                      <span className="pb-1 font-mono text-[11px] leading-none text-k-ink/40">
                        {plan.period}
                      </span>
                    </div>
                    {plan.note ? (
                      <p className="font-mono text-[11px] leading-[1.3] text-k-ink/50">
                        {plan.note}
                      </p>
                    ) : null}
                    <p className="text-[13px] leading-[1.2] text-k-ink/60">
                      {plan.desc}
                    </p>
                    <span className={`block h-px w-full ${plan.rule}`} />
                    <ul className="flex flex-col gap-2 pt-1">
                      <li className="font-mono text-[10px] leading-none text-k-ink/45">
                        {plan.featuresPrefix}
                      </li>
                      {plan.features.map((feature) => (
                        <li
                          key={feature}
                          className="flex items-start gap-2 text-xs leading-[1.4] text-k-ink/75"
                        >
                          <Check
                            className={`mt-0.5 size-3 shrink-0 ${plan.check}`}
                            aria-hidden
                          />
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  {plan.locked ? (
                    <span
                      className={`relative mt-6 flex h-10 w-full items-center justify-center overflow-hidden rounded-full border px-5 text-center text-base font-medium tracking-[-0.03em] ${plan.ctaClass}`}
                    >
                      coming later
                    </span>
                  ) : (
                    <Link
                      href={isSignedIn ? plan.signedInHref : plan.href}
                      className={`relative mt-6 flex h-10 w-full items-center justify-center overflow-hidden rounded-full border px-5 text-center text-base font-medium tracking-[-0.03em] transition-transform hover:scale-[1.02] active:scale-95 ${
                        plan.popular ? "font-mono" : ""
                      } ${plan.ctaClass}`}
                    >
                      {plan.popular ? <Shine /> : null}
                      {isSignedIn ? plan.signedInCta : plan.cta}
                    </Link>
                  )}
                </motion.article>
              </StaggerItem>
            ))}
          </StaggerGroup>

          <div
            aria-hidden
            className="mt-8 flex justify-end gap-0.5 pr-2 opacity-80"
          >
            <Draggable
              ariaHidden
              className="flex h-[25px] rotate-2 items-end gap-0.5 rounded-[3px] border border-k-border bg-k-surface px-[5px] py-1 shadow-[1px_3px_4px_#22189826]"
            >
              {[2, 4, 1, 3, 5, 2, 1, 4, 2, 5].map((width, index) => (
                <span
                  key={index}
                  className="block h-[13px] bg-k-deep-blue"
                  style={{ width }}
                />
              ))}
            </Draggable>
          </div>
        </div>
      </div>
    </section>
  )
}
