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
      "kompyutah gives you a linux desktop in the cloud, with a browser, a terminal, and files that stay saved. your ai agent controls it through one mcp url after you sign in. you can watch it live in your browser.",
  },
  {
    question: "is my desktop & data private?",
    answer:
      "yes. each account gets its own isolated desktop with its own disk and browser profile. nothing runs on your laptop. you can pause your desktop or save and restore snapshots from your desktop page.",
  },
  {
    question: "how does persistence work when my desktop is idle?",
    answer: `after ${DESKTOP_IDLE_MINUTES} minutes with no activity, the desktop pauses and keeps its disk. files and browser logins stay. when it starts again, the browser opens at a blank page and terminal programs have stopped.`,
  },
  {
    question: "which ai clients work with kompyutah?",
    answer:
      "any client that supports remote mcp servers, such as claude desktop, claude code, cursor, codex, and chatgpt. add the kompyutah mcp url, https://kompyutah.com/mcp, and sign in with oauth. the docs list setup steps for each client.",
  },
  {
    question: "how does live browser vnc & human takeover work?",
    answer:
      "open your desktop page to watch the desktop live. click take over to use the mouse and keyboard yourself. while you hold control, the agent cannot click, type, or change files. if you took over for a 2fa, passkey, or sso sign-in, the agent also cannot view the screen until you hand control back.",
  },
  {
    question: "how is this different from running an agent on my laptop?",
    answer: `an agent on your laptop shares your mouse, keyboard, and files, and it stops when your laptop sleeps. kompyutah gives the agent its own cloud desktop. that desktop pauses after ${DESKTOP_IDLE_MINUTES} minutes idle and keeps its files.`,
  },
  {
    question: "is it free to try? what happens if i hit the daily limit?",
    answer:
      "yes, and no card is needed. free gives you 1 cloud desktop, 1000 mcp tool calls per day, 1 snapshot, a live browser view, and a 7-day audit log. if you reach the daily limit, tool calls stop until the count resets at 00:00 utc. your desktop and files stay.",
  },
  {
    question: "are paid plans available?",
    answer:
      "yes. personal is $19 a month by card, plus tax at checkout, or 74,000 $KOMP a month. team plans are coming later. free stays open with no card. cancel a card plan from billing settings; access lasts until the period you already paid for ends. refunds are on /legal/refunds.",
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
            answers about the desktop, privacy, and getting started.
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
