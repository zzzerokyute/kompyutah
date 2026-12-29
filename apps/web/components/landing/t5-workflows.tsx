"use client"

import { motion } from "motion/react"

import {
  Reveal,
  StaggerGroup,
  StaggerItem,
} from "@/components/marketing/motion-primitives"
import {
  ChromeStar,
  FloatDeco,
  Orbit,
  PixelSticker,
  SectionDots,
  SectionHead,
  Stamp,
  Tape,
} from "@/components/landing/section-bits"

type Workflow = {
  client: string
  title: string
  desc: string
  meta: string
  card: string
  tag: string
  metaColor: string
}

const WORKFLOWS: Workflow[] = [
  {
    client: "claude desktop",
    title: "daily pr & linear triage",
    desc: "reviews overnight pull requests and updates linear issues in browser tabs that stayed signed in from yesterday.",
    meta: "browser · saved logins",
    card: "bg-[var(--k-aqua-top)] border-k-deep-blue",
    tag: "bg-k-surface text-k-ink/50 border-k-border",
    metaColor: "text-k-blue",
  },
  {
    client: "cursor",
    title: "analytics & billing check-ins",
    desc: "opens billing and product dashboards, exports csvs to a folder on the desktop, and summarizes what changed.",
    meta: "files · browser",
    card: "bg-[var(--k-highlight-soft)] border-k-highlight",
    tag: "bg-k-surface text-k-ink/50 border-k-border",
    metaColor: "text-k-blue",
  },
  {
    client: "browser",
    title: "2fa & sso handoff",
    desc: "when the agent hits a sign-in or 2fa prompt it asks for help. you click take over, approve, and hand control back.",
    meta: "take over · audit log",
    card: "bg-k-success-tint border-k-success",
    tag: "bg-k-surface text-k-ink/50 border-k-border",
    metaColor: "text-k-blue",
  },
  {
    client: "terminal",
    title: "builds & tests in the cloud",
    desc: "runs dev servers, browser test suites and builds while your laptop is closed. jobs pause when the desktop idles.",
    meta: "terminal · pauses when idle",
    card: "bg-[var(--k-aqua-top)] border-[var(--k-aqua-mid)]",
    tag: "bg-k-surface text-k-ink/50 border-k-border",
    metaColor: "text-k-blue",
  },
  {
    client: "snapshot",
    title: "snapshot before risky changes",
    desc: "saves a snapshot before a migration or a bulk update, then restores it when something breaks.",
    meta: "snapshot · restore",
    card: "bg-[var(--k-indigo-soft)] border-[#1D5AF0]",
    tag: "bg-k-surface text-k-ink/50 border-k-border",
    metaColor: "text-k-blue",
  },
  {
    client: "any mcp agent",
    title: "research workspace that lasts",
    desc: "keeps markdown notes, downloaded pdfs and bookmarks in one home folder across weeks.",
    meta: "files · saved disk",
    card: "bg-k-sky-bot border-k-sky-mid",
    tag: "bg-k-surface text-k-ink/50 border-k-border",
    metaColor: "text-k-blue",
  },
  {
    client: "browser",
    title: "vendor portals that need a login",
    desc: "fills invoices, downloads receipts and works through older portals that have no api, with your own cookies.",
    meta: "browser · saved logins",
    card: "bg-[linear-gradient(160deg,var(--k-gradient-yellow)_0%,#FFF7CC_45%,var(--bg-surface)_100%)] border-k-highlight",
    tag: "bg-k-surface text-k-ink/50 border-k-border",
    metaColor: "text-k-blue",
  },
  {
    client: "linux desktop",
    title: "desktop apps without apis",
    desc: "reads the windows of linux apps and operates them with clicks and keystrokes, right next to the browser.",
    meta: "desktop apps · clicks and typing",
    card: "bg-[linear-gradient(160deg,var(--k-aqua-mid)_0%,#E4EEFF_45%,var(--k-aqua-top)_100%)] border-k-deep-blue",
    tag: "bg-k-surface text-k-ink/50 border-k-border",
    metaColor: "text-k-blue",
  },
]

export function WorkflowsSection() {
  return (
    <section
      id="sandbox"
      className="relative overflow-hidden bg-[linear-gradient(135deg,var(--k-aqua-top)_0%,var(--bg-paper)_42%,var(--k-cream-warm2)_100%)] landing-section"
    >
      <SectionDots />
      <div className="landing-container relative">
        <SectionHead
          pill="♪ WORKFLOWS ♪"
          pillClass="border-k-highlight bg-k-highlight text-black/60"
          title="what agents run on kompyutah"
          sub="eight jobs people already hand over, from overnight pull requests to vendor portals that never got an api."
          metaA="your laptop stays yours ♡"
          metaB="8 jobs · one desktop"
          marquee
        />

        <div className="landing-head-gap relative">
          <FloatDeco className="top-1/2 -left-4 hidden lg:block" duration={7}>
            <Stamp
              label="ONLINE 24/7"
              color="var(--k-success)"
              className="-rotate-3"
            />
          </FloatDeco>
          <FloatDeco
            className="top-16 -right-3 hidden lg:block"
            delay={0.9}
            duration={6.5}
          >
            <PixelSticker kind="floppy" className="rotate-[6deg]" />
          </FloatDeco>
          <ChromeStar
            size={24}
            className="absolute -top-3 left-2 hidden lg:block"
          />
          <ChromeStar
            size={18}
            className="absolute top-48 -right-2 hidden lg:block"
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
            stagger={0.05}
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            {WORKFLOWS.map((workflow) => (
              <StaggerItem key={workflow.title} className="h-full">
                <motion.article
                  whileHover={{ y: -5, scale: 1.01 }}
                  whileTap={{ scale: 0.99 }}
                  transition={{ type: "spring", stiffness: 340, damping: 26 }}
                  className={`flex h-full min-h-[170px] flex-col gap-[9px] rounded-lg border p-[18px] shadow-[0_4px_12px_#00000014] ${workflow.card}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] leading-none text-k-ink/50">
                      {workflow.client}
                    </span>
                    <span
                      className={`flex h-[18px] items-center rounded-full border px-[7px] font-mono text-[8px] leading-none ${workflow.tag}`}
                    >
                      mcp
                    </span>
                  </div>
                  <h3 className="text-base leading-[1.5] font-medium tracking-[-0.03em] text-k-ink">
                    {workflow.title}
                  </h3>
                  <p className="text-xs leading-[1.4] text-k-ink/60">
                    {workflow.desc}
                  </p>
                  <span
                    className={`mt-auto pt-1 font-mono text-[10px] leading-normal ${workflow.metaColor}`}
                  >
                    {workflow.meta}
                  </span>
                </motion.article>
              </StaggerItem>
            ))}
          </StaggerGroup>

          <Reveal delay={0.1}>
            <p className="mt-7 text-center font-mono text-[10px] leading-normal text-k-ink/40">
              your laptop stays yours · the desktop is the one on shift ♪
            </p>
          </Reveal>
        </div>
      </div>
    </section>
  )
}
