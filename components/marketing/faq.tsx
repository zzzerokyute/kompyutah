"use client"

import { Plus, X } from "lucide-react"
import { useState } from "react"

import { DESKTOP_IDLE_MINUTES } from "@/lib/desktop-idle"

type FaqItem = {
  question: string
  answer: string
}

const FAQ_ITEMS: readonly FaqItem[] = [
  {
    question: "what is kompyutah?",
    answer:
      "kompyutah gives you a dedicated, persistent linux cloud desktop (x11, headed chromium, terminal, and a durable /home directory) driven through a single authenticated mcp endpoint and watched live in your browser over vnc.",
  },
  {
    question: "is my desktop & data private?",
    answer:
      "yes. each user gets an isolated microvm with its own disk, browser profile, and network session. nothing touches your personal laptop, and you can pause, snapshot, or wipe your desktop at any time.",
  },
  {
    question: "how does persistence work when my desktop is idle?",
    answer:
      "when idle, your machine pauses cleanly instead of resetting. open chromium tabs, cookies, signed-in sessions, terminal state, and files in /home remain intact and resume right where your agent left off.",
  },
  {
    question: "which ai clients work with kompyutah?",
    answer:
      "any mcp-compatible client — including claude desktop, cursor, and custom agent harnesses. copy your personal mcp.json url and connect with zero local daemons or fragile browser drivers.",
  },
  {
    question: "how does live browser vnc & human takeover work?",
    answer:
      "open your desktop in any browser tab to watch display=:99 in real time. whenever an agent hits a 2fa prompt, captcha, or nuanced edit, click take over to pause agent actions, use the cursor and keyboard yourself, and hand control back.",
  },
  {
    question: "how is this different from running an agent on my laptop?",
    answer:
      "running agents locally forces them to fight you for your mouse and keyboard, exposes local ssh keys and personal files, and dies whenever your laptop sleeps. kompyutah isolates the agent on its own always-on machine.",
  },
  {
    question: "is it free to try? what happens if i hit the daily limit?",
    answer: `yes — the free plan gives you 1 persistent cloud desktop (${DESKTOP_IDLE_MINUTES}-minute idle pause), 30 mcp tool calls per day, 1 snapshot, and live browser vnc with no card required. if you hit the daily limit, your desktop and files stay safe until the counter resets or you upgrade to personal.`,
  },
  {
    question: "can i cancel anytime?",
    answer:
      "yes. both personal ($19/mo with a 7-day free trial) and team ($39/seat/mo) can be canceled anytime from your billing settings with no lock-in.",
  },
] as const

export function Faq() {
  const [openIndex, setOpenIndex] = useState<number | null>(null)

  return (
    <section id="faq" className="py-20">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <div className="mb-10 text-center">
          <span className="pill-badge">faq</span>
          <h2 className="mt-4 text-3xl font-semibold tracking-tight text-[var(--fg-ink)] sm:text-4xl">
            frequently asked questions
          </h2>
          <p className="mt-2.5 text-base text-[var(--fg-muted)]">
            what to know about kompyutah, isolation, and getting started.
          </p>
        </div>

        <div className="space-y-3">
          {FAQ_ITEMS.map((item, index) => {
            const isOpen = openIndex === index
            return (
              <div key={item.question} className="os-window overflow-hidden">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenIndex(isOpen ? null : index)}
                  className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-[var(--bg-chrome)]/45"
                >
                  <span className="text-sm font-medium tracking-tight text-[var(--fg-ink)] sm:text-[15px]">
                    {item.question}
                  </span>
                  {isOpen ? (
                    <X
                      className="size-4 shrink-0 text-[var(--fg-muted)]"
                      aria-hidden
                    />
                  ) : (
                    <Plus
                      className="size-4 shrink-0 text-[var(--fg-muted)]"
                      aria-hidden
                    />
                  )}
                </button>

                {isOpen ? (
                  <div className="border-t border-[var(--border-subtle)]/70 px-5 pt-3 pb-4 text-sm leading-relaxed text-[var(--fg-muted)]">
                    {item.answer}
                  </div>
                ) : null}
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
