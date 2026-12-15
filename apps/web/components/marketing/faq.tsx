"use client"

import { Plus } from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
import { useState } from "react"

import {
  Reveal,
  SPRING_GENTLE,
  SPRING_SNAPPY,
  StaggerGroup,
  StaggerItem,
} from "@/components/marketing/motion-primitives"
import { DESKTOP_IDLE_MINUTES } from "@kompyutah/desktop"

type FaqItem = {
  question: string
  answer: string
}

const FAQ_ITEMS: readonly FaqItem[] = [
  {
    question: "what is kompyutah?",
    answer:
      "kompyutah gives you a dedicated linux cloud desktop (x11, headed chromium, a terminal, and a durable home directory) driven through one authenticated mcp endpoint and watched live in your browser over vnc.",
  },
  {
    question: "is my desktop & data private?",
    answer:
      "yes. each user gets an isolated microvm with its own disk, browser profile, and network session. nothing touches your personal laptop, and you can pause, snapshot, or wipe your desktop at any time.",
  },
  {
    question: "how does persistence work when my desktop is idle?",
    answer:
      "after 20 minutes with no activity the vm stops and keeps the disk. files and the browser profile stay. chromium starts again at about:blank, and terminal processes are gone.",
  },
  {
    question: "which ai clients work with kompyutah?",
    answer:
      "any mcp-compatible client — including claude desktop, cursor, and custom agent harnesses. copy your personal mcp.json url and connect with zero local daemons or fragile browser drivers.",
  },
  {
    question: "how does live browser vnc & human takeover work?",
    answer:
      "open your desktop in any browser tab to watch display=:99 in real time. take over blocks agent writes so you can use the cursor and keyboard. browser and ui reads still run, unless the handoff is 2fa, passkey, or sso. hand control back when you are done.",
  },
  {
    question: "how is this different from running an agent on my laptop?",
    answer:
      "running agents locally forces them to fight you for your mouse and keyboard, exposes local ssh keys and personal files, and dies whenever your laptop sleeps. kompyutah isolates the agent on its own cloud desktop. that desktop pauses after 20 minutes idle, which stops the vm.",
  },
  {
    question: "is it free to try? what happens if i hit the daily limit?",
    answer: `yes. the free plan gives you 1 cloud desktop (${DESKTOP_IDLE_MINUTES}-minute idle pause), 1000 mcp tool calls per day, 1 snapshot, and live browser vnc with no card required. if you hit the daily limit, tool calls stop until the counter resets the next utc day. the desktop and files stay. there is no personal upgrade yet.`,
  },
  {
    question: "are paid plans available?",
    answer:
      "not yet. personal ($19/mo) and team ($39/seat/mo) are in the catalog, and billing settings are off. the open plan is free.",
  },
] as const

export function Faq() {
  const [openIndex, setOpenIndex] = useState<number | null>(null)

  return (
    <section id="faq" className="py-20">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <Reveal className="mb-10 text-center">
          <span className="pill-badge">faq</span>
          <h2 className="mt-4 text-3xl font-semibold tracking-tight text-[var(--fg-ink)] sm:text-4xl">
            frequently asked questions
          </h2>
          <p className="mt-2.5 text-base text-[var(--fg-muted)]">
            what to know about kompyutah, isolation, and getting started.
          </p>
        </Reveal>

        <StaggerGroup stagger={0.05} className="space-y-3">
          {FAQ_ITEMS.map((item, index) => {
            const isOpen = openIndex === index
            return (
              <StaggerItem key={item.question}>
                <div className="os-window overflow-hidden">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenIndex(isOpen ? null : index)}
                    className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-[var(--bg-chrome)]/45"
                  >
                    <span className="text-sm font-medium tracking-tight text-[var(--fg-ink)] sm:text-[15px]">
                      {item.question}
                    </span>
                    <motion.span
                      animate={{ rotate: isOpen ? 45 : 0 }}
                      transition={SPRING_SNAPPY}
                      className="inline-flex shrink-0 text-[var(--fg-muted)]"
                      aria-hidden
                    >
                      <Plus className="size-4" />
                    </motion.span>
                  </button>

                  <AnimatePresence initial={false}>
                    {isOpen ? (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{
                          height: SPRING_GENTLE,
                          opacity: { duration: 0.18 },
                        }}
                        className="overflow-hidden"
                      >
                        <div className="border-t border-[var(--border-subtle)]/70 px-5 pt-3 pb-4 text-sm leading-relaxed text-[var(--fg-muted)]">
                          {item.answer}
                        </div>
                      </motion.div>
                    ) : null}
                  </AnimatePresence>
                </div>
              </StaggerItem>
            )
          })}
        </StaggerGroup>
      </div>
    </section>
  )
}
