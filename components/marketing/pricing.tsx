"use client"

import { Check } from "lucide-react"

import { useSketchToast } from "@/components/marketing/shell"

const plans = [
  {
    name: "Hobby / Sketcher",
    price: "$0",
    cadence: "/ month",
    blurb: "For late-night hackathons & testing your first GUI agent.",
    features: [
      "20 hours free compute / mo",
      "2 concurrent desktop VMs",
      "2 vCPU / 4GB RAM per box",
      "5 saved VM snapshots",
    ],
    cta: "Get Free API Key",
    inverted: false,
    hatch: false,
    toastTitle: "Hobby API Key Generated!",
    toastMessage: "Check your clipboard: kompyutah_test_99x7a...",
  },
  {
    name: "Pro Operator",
    price: "$29",
    cadence: "/ month + usage",
    blurb: "For indie hackers shipping production autonomous workflows.",
    features: [
      "150 hours included ($0.08/hr after)",
      "25 concurrent desktop VMs",
      "4 vCPU / 16GB RAM per box",
      "Unlimited instant VM forks",
      "Custom Docker / Nix images",
    ],
    cta: "Start Shipping ->",
    inverted: true,
    hatch: true,
    toastTitle: "Pro Workspace Ready!",
    toastMessage: "Redirecting to Kompyutah Operator Console...",
  },
  {
    name: "Swarm Cluster",
    price: "$199",
    cadence: "/ month",
    blurb: "For multi-agent swarms scraping, testing & operating at scale.",
    features: [
      "1,200 compute hours included",
      "200+ concurrent desktop VMs",
      "Optional GPU acceleration",
      "Private VPC & static egress IPs",
    ],
    cta: "Spin Up Swarm",
    inverted: false,
    hatch: false,
    toastTitle: "Swarm Provisioning",
    toastMessage: "Dedicated Firecracker pool reserved.",
  },
]

export function Pricing() {
  const toast = useSketchToast()

  return (
    <section id="pricing" className="py-16 lg:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto mb-12 max-w-2xl text-center">
          <span className="font-mono rounded-full border-2 border-current px-3 py-1 text-xs tracking-widest uppercase">
            Simple Pricing
          </span>
          <h2 className="font-sketch mt-4 text-3xl font-bold sm:text-5xl">
            Pay per active VM second.
          </h2>
          <p className="font-hand mt-2 text-xl opacity-85">
            <span className="hand-strike">complex enterprise sales calls</span>
            &nbsp; Just spin up desktops and build.
          </p>
        </div>
        <div className="grid grid-cols-1 items-stretch gap-8 md:grid-cols-3">
          {plans.map((plan) => (
            <div
              key={plan.name}
              className={`${plan.hatch ? "sketch-box-alt hatch-pattern" : "sketch-box"} relative flex flex-col justify-between p-6 sm:p-8`}
            >
              {plan.hatch ? (
                <div className="absolute -top-4 right-5 rounded-full bg-[var(--fg-ink)] px-3 py-1 font-mono text-xs font-bold text-[var(--bg-paper)]">
                  MOST USED FR
                </div>
              ) : null}
              <div
                className={
                  plan.hatch
                    ? "rounded-xl border-2 border-current bg-[var(--bg-paper)] p-4"
                    : ""
                }
              >
                <span className="font-mono rounded border border-current px-2 py-0.5 text-xs font-bold uppercase">
                  {plan.name}
                </span>
                <div className="mt-4 flex items-baseline gap-1">
                  <span className="font-sketch text-5xl font-bold">
                    {plan.price}
                  </span>
                  <span className="font-mono text-sm opacity-75">
                    {plan.cadence}
                  </span>
                </div>
                <p className="font-hand mt-2 text-lg opacity-80">
                  {plan.blurb}
                </p>
                <ul className="mt-6 space-y-2.5 font-mono text-xs sm:text-sm">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-1.5">
                      <Check className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                className={`${plan.inverted ? "sketch-btn-inverted mt-6" : "sketch-btn mt-8"} w-full py-3 font-sketch text-lg font-bold`}
                onClick={() => toast(plan.toastTitle, plan.toastMessage)}
              >
                {plan.cta}
              </button>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
