import { Check } from "lucide-react"
import Link from "next/link"

type Plan = {
  id: string
  name: string
  price: string
  cadence: string
  note: string
  blurb: string
  features: readonly string[]
  cta: string
  href: string
  primary: boolean
}

const PLANS: readonly Plan[] = [
  {
    id: "free",
    name: "free",
    price: "$0",
    cadence: "/ mo",
    note: "no card required",
    blurb:
      "try a real cloud desktop with daily agent call and checkpoint limits.",
    features: [
      "1 persistent cloud desktop (30-min idle pause)",
      "30 MCP tool calls per day",
      "1 instant checkpoint snapshot",
      "Live browser VNC view & instant takeover",
      "7-day audit trail & 2-seat team preview",
    ],
    cta: "try free",
    href: "/auth/sign-up",
    primary: false,
  },
  {
    id: "personal",
    name: "personal",
    price: "$19",
    cadence: "/ mo",
    note: "7-day free trial",
    blurb: "your own persistent cloud desktop for daily agent workflows.",
    features: [
      "1 persistent cloud desktop (4 vCPU · 8 GB RAM)",
      "Unlimited MCP tool calls per day",
      "10 instant checkpoint snapshots",
      "Live browser VNC view & instant cursor takeover",
      "30-day session audit trail",
    ],
    cta: "start personal desktop",
    href: "/auth/sign-up",
    primary: false,
  },
  {
    id: "team",
    name: "team",
    price: "$39",
    cadence: "/ seat / mo",
    note: "for teams",
    blurb: "one isolated desktop per member with shared visibility.",
    features: [
      "1 persistent cloud desktop per team member",
      "Shared browser VNC observation & admin handoff",
      "25 instant checkpoint snapshots per desktop",
      "Unlimited MCP calls & role controls",
      "90-day audit trail & team workspaces",
    ],
    cta: "create team workspace",
    href: "/auth/sign-up",
    primary: true,
  },
]

export function Pricing() {
  return (
    <section id="pricing" className="py-20">
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        <div className="mb-12 text-center">
          <h2 className="text-3xl font-semibold tracking-tight text-[var(--fg-ink)] sm:text-4xl">
            simple, honest pricing.
          </h2>
          <p className="mt-2.5 text-base text-[var(--fg-muted)]">
            start free without a card. upgrade when your agent runs daily.
          </p>
        </div>

        <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-3">
          {PLANS.map((plan) => (
            <div
              key={plan.id}
              className={`os-window relative flex flex-col justify-between p-6 sm:p-7 ${
                plan.primary
                  ? "border-[var(--accent-cobalt)]/55 shadow-[var(--window-shadow-raised)]"
                  : ""
              }`}
            >
              {plan.primary ? (
                <div
                  aria-hidden="true"
                  className="font-note pointer-events-none absolute -top-4 right-5 flex -rotate-3 items-center gap-1 rounded-full border border-[var(--accent-crimson)]/45 bg-[var(--bg-surface)] px-3 py-0.5 text-base font-bold text-[var(--accent-crimson)] shadow-xs"
                >
                  <span>{plan.note}</span>
                </div>
              ) : null}

              <div>
                <div className="flex items-baseline justify-between border-b border-[var(--border-subtle)] pb-4">
                  <span className="font-mono text-xs font-semibold tracking-wide uppercase text-[var(--fg-ink)]">
                    {plan.name}
                  </span>
                  {!plan.primary ? (
                    <span className="font-mono text-[11px] text-[var(--fg-muted)]">
                      {plan.note}
                    </span>
                  ) : null}
                </div>

                <div className="mt-5 flex items-baseline gap-1.5">
                  <span className="text-4xl font-semibold tracking-tight text-[var(--fg-ink)] tabular-nums sm:text-5xl">
                    {plan.price}
                  </span>
                  <span className="font-mono text-xs text-[var(--fg-muted)]">
                    {plan.cadence}
                  </span>
                </div>

                <p className="mt-2 text-sm text-[var(--fg-muted)]">
                  {plan.blurb}
                </p>

                <ul className="mt-6 space-y-2.5 border-t border-dashed border-[var(--border-subtle)] pt-5 text-sm text-[var(--fg-ink)]">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2.5">
                      <Check
                        className={`mt-0.5 size-4 shrink-0 ${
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

              <div className="mt-8">
                <Link
                  href={plan.href}
                  className={`${plan.primary ? "btn-aqua" : "btn-paper"} inline-flex w-full items-center justify-center py-2.5 text-sm font-medium`}
                >
                  {plan.cta}
                </Link>
              </div>
            </div>
          ))}
        </div>

        <p className="mt-8 text-center font-mono text-xs text-[var(--fg-muted)]">
          need dedicated VPC or custom specs?{" "}
          <a
            href="mailto:hello@kompyutah.dev"
            className="underline decoration-[var(--border-strong)] underline-offset-4 transition-colors hover:text-[var(--fg-ink)]"
          >
            hello@kompyutah.dev
          </a>
        </p>
      </div>
    </section>
  )
}
