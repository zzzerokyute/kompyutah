"use client"

import { motion, useScroll, useSpring, useTransform } from "motion/react"
import { useRef } from "react"

import {
  Reveal,
  SPRING_BOUNCY,
  SPRING_GENTLE,
  SpringHover,
  StaggerGroup,
  StaggerItem,
  VIEWPORT_ONCE,
} from "@/components/marketing/motion-primitives"

type WorkflowCard = {
  id: string
  client: string
  handle: string
  title: string
  description: string
  tags: string
  tintClass: string
}

const WORKFLOWS: readonly WorkflowCard[] = [
  {
    id: "triage",
    client: "claude desktop",
    handle: "via mcp",
    title: "daily pr & linear triage",
    description:
      "reviews overnight pull requests and updates linear issues in browser tabs that stayed signed in from yesterday.",
    tags: "browser · saved logins",
    tintClass:
      "bg-gradient-to-b from-[#d8ead9] to-[#e9f3ea] dark:from-[#1f3124] dark:to-[#19261d]",
  },
  {
    id: "metrics",
    client: "cursor",
    handle: "via mcp",
    title: "analytics & billing check-ins",
    description:
      "opens billing and product dashboards, exports csvs to a folder on the desktop, and summarizes what changed.",
    tags: "files · browser",
    tintClass:
      "bg-gradient-to-b from-[#dce6f7] to-[#eaf0fb] dark:from-[#1d293e] dark:to-[#172133]",
  },
  {
    id: "handoff",
    client: "browser",
    handle: "live view",
    title: "2fa & sso handoff",
    description:
      "when the agent reaches a sign-in or 2fa prompt, it asks for help. you click take over, approve it, and hand control back.",
    tags: "take over · audit log",
    tintClass:
      "bg-gradient-to-b from-[#f3dde0] to-[#f8eaec] dark:from-[#362024] dark:to-[#29181b]",
  },
  {
    id: "devserver",
    client: "terminal",
    handle: "via mcp",
    title: "builds & tests in the cloud",
    description:
      "runs dev servers, browser test suites, and builds in the cloud while your laptop is closed. these jobs stop when the desktop pauses after 20 minutes idle.",
    tags: "terminal · pauses when idle",
    tintClass:
      "bg-gradient-to-b from-[#d8eef2] to-[#e8f5f8] dark:from-[#1b3036] dark:to-[#152529]",
  },
  {
    id: "snapshots",
    client: "snapshot",
    handle: "saved state",
    title: "snapshot before risky changes",
    description:
      "saves a snapshot of the desktop before a migration or a bulk update, then restores that snapshot if something breaks.",
    tags: "snapshot · restore",
    tintClass:
      "bg-gradient-to-b from-[#f4e4d2] to-[#f9efe4] dark:from-[#36291c] dark:to-[#291f15]",
  },
  {
    id: "research",
    client: "any mcp agent",
    handle: "via mcp",
    title: "research workspace that lasts",
    description:
      "keeps markdown notes, downloaded pdfs, and browser bookmarks in one home folder across weeks.",
    tags: "files · saved disk",
    tintClass:
      "bg-gradient-to-b from-[#ebe6d3] to-[#f3efe2] dark:from-[#2f2b1f] dark:to-[#242117]",
  },
  {
    id: "portals",
    client: "browser",
    handle: "via mcp",
    title: "vendor portals that need a login",
    description:
      "fills invoices, downloads receipts, and works through older web portals that have no api. your own browser cookies stay on your laptop.",
    tags: "browser · saved logins",
    tintClass:
      "bg-gradient-to-b from-[#f2dce5] to-[#f8eaef] dark:from-[#341f29] dark:to-[#27171f]",
  },
  {
    id: "gui",
    client: "linux desktop",
    handle: "via mcp",
    title: "desktop apps without apis",
    description:
      "reads the windows of linux desktop apps and operates them with clicks and keystrokes, next to the browser.",
    tags: "desktop apps · clicks and typing",
    tintClass:
      "bg-gradient-to-b from-[#e1e3f5] to-[#edeef9] dark:from-[#22243b] dark:to-[#1a1c2e]",
  },
] as const

export function WorkflowsGrid() {
  const sectionRef = useRef<HTMLElement>(null)
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start end", "end start"],
  })
  const headingX = useSpring(
    useTransform(scrollYProgress, [0, 1], [-24, 24]),
    SPRING_GENTLE
  )

  return (
    <section ref={sectionRef} className="relative overflow-hidden py-20">
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        <Reveal className="mb-5 text-center">
          <span className="pill-badge">workflows</span>
        </Reveal>
      </div>

      {/* Repeating edge-to-edge display heading with tilted sticker */}
      <div className="relative mb-12 flex items-center justify-center overflow-hidden py-3">
        <motion.div
          style={{ x: headingX }}
          className="flex items-center gap-8 whitespace-nowrap"
        >
          <span
            aria-hidden="true"
            className="hidden text-3xl font-semibold tracking-tight text-[var(--fg-ink)]/20 select-none md:inline sm:text-4xl"
          >
            what agents run on kompyutah
          </span>
          <h2 className="text-3xl font-semibold tracking-tight text-[var(--fg-ink)] sm:text-4xl">
            what agents run on kompyutah
          </h2>
          <span
            aria-hidden="true"
            className="hidden text-3xl font-semibold tracking-tight text-[var(--fg-ink)]/20 select-none md:inline sm:text-4xl"
          >
            what agents run on kompyutah
          </span>
        </motion.div>

        <motion.div
          aria-hidden="true"
          initial={{ opacity: 0, scale: 0.75, rotate: 4 }}
          whileInView={{ opacity: 1, scale: 1, rotate: 12 }}
          viewport={VIEWPORT_ONCE}
          transition={{ ...SPRING_BOUNCY, delay: 0.12 }}
          className="font-note pointer-events-none absolute -top-1 right-4 hidden rounded-full border border-[var(--border-strong)] bg-gradient-to-r from-[#d8f3dc] via-[#fef9c3] to-[#dbeafe] px-3.5 py-0.5 text-base font-bold text-[#161b22] shadow-sm md:block lg:right-[18%]"
        >
          your laptop stays yours
        </motion.div>
      </div>

      <div className="relative mx-auto max-w-5xl px-4 sm:px-6">
        <StaggerGroup
          stagger={0.045}
          className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3"
        >
          {WORKFLOWS.map((item) => (
            <StaggerItem key={item.id} className="flex">
              <SpringHover className="flex w-full">
                <article className="os-window flex w-full flex-col justify-between overflow-hidden">
                  <div>
                    <div
                      className={`flex items-center justify-between border-b border-[var(--border-subtle)] px-3 py-1.5 ${item.tintClass}`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="size-2 rounded-full bg-[#ff5f57]" />
                        <span className="size-2 rounded-full bg-[#febc2e]" />
                        <span className="size-2 rounded-full bg-[#28c840]" />
                      </div>
                      <span className="font-mono text-[10px] text-[#5c6776] dark:text-[#98a2b3]">
                        ×
                      </span>
                    </div>

                    <div className="p-4">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-[var(--fg-ink)]">
                            {item.client}
                          </p>
                          <p className="truncate font-mono text-[10.5px] text-[var(--fg-muted)]">
                            {item.handle}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-chrome)] px-2 py-0.5 font-mono text-[10px] text-[var(--accent-cobalt)]">
                          mcp
                        </span>
                      </div>

                      <h3 className="mt-3 text-sm font-semibold tracking-tight text-[var(--fg-ink)]">
                        {item.title}
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-[var(--fg-muted)]">
                        {item.description}
                      </p>
                    </div>
                  </div>

                  <div className="border-t border-dashed border-[var(--border-subtle)] px-4 py-2 font-mono text-[10px] text-[var(--fg-muted)]">
                    {item.tags}
                  </div>
                </article>
              </SpringHover>
            </StaggerItem>
          ))}
        </StaggerGroup>

        {/* Subtle bottom paper fade matching heyclicky grid */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[var(--bg-paper)] via-[var(--bg-paper)]/65 to-transparent"
        />
      </div>
    </section>
  )
}
