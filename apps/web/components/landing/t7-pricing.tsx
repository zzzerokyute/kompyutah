"use client"

import { Check } from "lucide-react"
import { motion } from "motion/react"
import Link from "next/link"

import {
  Reveal,
  StaggerGroup,
  StaggerItem,
} from "@/components/marketing/motion-primitives"
import { Draggable } from "@/components/marketing/sticker-drag"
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

type Plan = {
  name: string
  price: string
  period: string
  desc: string
  features: string[]
  cta: string
  href: string
  card: string
  rule: string
  check: string
  ctaClass: string
  popular?: boolean
}

const PLANS: Plan[] = [
  {
    name: "starter",
    price: "$0",
    period: "/forever",
    desc: "a parked desktop for the agent you already use.",
    features: [
      "1 desktop · 2 cpu · 1.5gb ram",
      "live view in the browser",
      "mcp url + rest api",
      "20gb disk · 30 day snapshot",
    ],
    cta: "start free",
    href: "/auth/sign-in?redirectTo=%2Fdesktop",
    card: "bg-[var(--k-aqua-top)] border-[var(--k-aqua-mid)]",
    rule: "bg-[var(--k-aqua-mid)]",
    check: "text-k-success",
    ctaClass:
      "border-[#626262] bg-[linear-gradient(180deg,var(--k-silver-1)_0%,var(--k-silver-2)_42%,var(--k-silver-3)_100%)] text-k-ink shadow-[0_10px_24px_#0000001F,inset_0_1px_1px_#FFFFFFCC]",
  },
  {
    name: "pro",
    price: "$20",
    period: "/month",
    desc: "for daily work that has to survive your laptop.",
    features: [
      "4 desktops · 4 cpu · 8gb ram",
      "priority wake in 2s",
      "200gb disk · 7 day history",
      "chrome profile + logins kept",
      "handoff from cursor & claude",
    ],
    cta: "get pro",
    href: "/auth/sign-in?redirectTo=%2Fdesktop",
    card: "bg-[linear-gradient(180deg,var(--k-aqua-top)_0%,var(--k-aqua-mid)_35%,var(--k-aqua-bot)_100%)] border-k-deep-blue",
    rule: "bg-[#8DB7F5]",
    check: "text-k-deep-blue",
    ctaClass:
      "border-[#626262] bg-[linear-gradient(180deg,var(--k-silver-1)_0%,var(--k-silver-2)_42%,var(--k-silver-3)_100%)] text-k-ink shadow-[0_10px_24px_#0000001F,inset_0_1px_1px_#FFFFFFCC]",
    popular: true,
  },
  {
    name: "studio",
    price: "$60",
    period: "/month",
    desc: "shared cloud desktops for a small team.",
    features: [
      "10 seats · 1tb pooled disk",
      "shared snapshots & templates",
      "sso + audit log",
      "private mcp endpoint",
    ],
    cta: "talk to us",
    href: "/links",
    card: "bg-[var(--k-highlight-soft)] border-k-highlight",
    rule: "bg-k-highlight",
    check: "text-k-success",
    ctaClass:
      "border-[#626262] bg-[linear-gradient(180deg,var(--k-silver-1)_0%,var(--k-silver-2)_42%,var(--k-silver-3)_100%)] text-k-ink shadow-[0_10px_24px_#0000001F,inset_0_1px_1px_#FFFFFFCC]",
  },
]

export function PricingSection() {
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
          title="pay for the desktop, not the seat"
          sub="every plan keeps the machine awake while you're gone. cancel whenever, the snapshot stays for 30 days."
          subExtra="free is open now · personal is live with $KOMP · team is coming later ♪"
          metaA="billed monthly · usd · no card for free (^_^)"
        />

        <div className="landing-head-gap relative">
          <Draggable
            ariaHidden
            className="absolute top-[110px] right-[4%] z-30 hidden h-6 rotate-2 items-center rounded-full border border-k-orange bg-k-orange px-2.5 font-mono text-[10px] leading-none whitespace-nowrap text-white shadow-[0_2px_2px_#0000001F] lg:flex"
          >
            (^_^) cancel anytime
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
              <StaggerItem key={plan.name} className="h-full">
                <motion.article
                  whileHover={{ y: -5 }}
                  transition={{ type: "spring", stiffness: 320, damping: 24 }}
                  className={`flex h-full flex-col rounded-lg border p-[22px] shadow-[0_4px_12px_#00000014] ${
                    plan.card
                  } ${plan.popular ? "border-2" : ""}`}
                >
                  <div className="flex flex-1 flex-col gap-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] leading-none text-k-ink/50">
                        {plan.name}
                      </span>
                      {plan.popular ? (
                        <span className="flex h-7 items-center rounded-full border border-k-deep-blue bg-[linear-gradient(180deg,var(--k-aqua-top)_0%,var(--k-aqua-2)_18%,var(--k-aqua-mid)_50%,var(--k-aqua-4)_80%,var(--k-aqua-bot)_100%)] px-3 text-[13px] leading-none font-medium tracking-[-0.32px] whitespace-nowrap text-k-ink">
                          popular
                        </span>
                      ) : null}
                    </div>
                    <div className="flex items-end gap-1.5">
                      <span className="text-[32px] leading-[1.1] font-medium tracking-[-0.03em] text-k-ink">
                        {plan.price}
                      </span>
                      <span className="pb-1 font-mono text-[11px] leading-none text-k-ink/40">
                        {plan.period}
                      </span>
                    </div>
                    <p className="text-[13px] leading-[1.2] text-k-ink/60">
                      {plan.desc}
                    </p>
                    <span className={`block h-px w-full ${plan.rule}`} />
                    <ul className="flex flex-col gap-2 pt-1">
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
                  <Link
                    href={plan.href}
                    className={`relative mt-6 flex h-10 w-full items-center justify-center overflow-hidden rounded-full border px-5 text-center text-base font-medium tracking-[-0.03em] transition-transform hover:scale-[1.02] active:scale-95 ${
                      plan.name === "pro" ? "font-mono" : ""
                    } ${plan.ctaClass}`}
                  >
                    {plan.popular ? <Shine /> : null}
                    {plan.cta}
                  </Link>
                </motion.article>
              </StaggerItem>
            ))}
          </StaggerGroup>

          <Reveal delay={0.15}>
            <div className="mt-6 flex flex-col items-start justify-between gap-5 rounded-2xl border border-[var(--k-aqua-mid)] bg-[linear-gradient(180deg,var(--k-aqua-top)_0%,var(--k-indigo-soft)_55%,var(--k-highlight-tint)_100%)] p-6 shadow-[0_4px_12px_#00000014] md:flex-row md:items-center md:gap-6 md:px-8">
              <div className="flex flex-col gap-1.5">
                <h3 className="text-[20px] leading-none font-medium tracking-[-0.03em] text-k-deep-blue">
                  &lt; need something custom? &gt;
                </h3>
                <p className="max-w-[760px] text-[13px] leading-[1.2] text-k-ink/60">
                  need a bigger desktop, a private network, or help running
                  kompyutah on your own machines? reach out and we&apos;ll talk
                  it through.
                </p>
              </div>
              <Link
                href="/links"
                className="flex h-10 shrink-0 items-center justify-center rounded-full border border-k-highlight bg-k-highlight px-5 text-base font-medium tracking-[-0.03em] whitespace-nowrap text-black shadow-[0_2px_2px_#0000001F] transition-transform hover:scale-[1.03] active:scale-95"
              >
                reach out to us →
              </Link>
            </div>
          </Reveal>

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
