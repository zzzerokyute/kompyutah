"use client"

import { Minus, Plus } from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
import Link from "next/link"
import { useState } from "react"

import {
  Reveal,
  SPRING_GENTLE,
  SPRING_SNAPPY,
} from "@/components/marketing/motion-primitives"
import {
  ChromeStar,
  FloatDeco,
  Orbit,
  PixelSticker,
  SectionHead,
  Stamp,
  Tape,
} from "@/components/landing/section-bits"

type FaqItem = {
  question: string
  answer: string
  chip: string
  chipBorder: string
  chipText: string
  highlight?: boolean
}

const FAQ_ITEMS: FaqItem[] = [
  {
    question: "what is kompyutah?",
    answer:
      "a persistent cloud desktop your agent drives over one mcp url. files, logins and browser cookies live on that desktop, not on your laptop.",
    chip: "bg-[var(--k-aqua-top)]",
    chipBorder: "border-[var(--k-aqua-mid)]",
    chipText: "text-k-deep-blue",
    highlight: true,
  },
  {
    question: "is my desktop & data private?",
    answer:
      "yes. each account gets its own isolated desktop with its own disk and browser profile. nothing runs on your laptop. you can pause your desktop or save and restore snapshots from your desktop page.",
    chip: "bg-[var(--k-highlight-soft)]",
    chipBorder: "border-k-highlight",
    chipText: "text-k-traffic-yellow",
  },
  {
    question: "how does persistence work when my desktop is idle?",
    answer:
      "after a short idle pause, the desktop keeps its disk. files and browser logins stay. when it starts again, the browser opens at a blank page and terminal programs have stopped.",
    chip: "bg-k-success-tint",
    chipBorder: "border-k-success",
    chipText: "text-k-success",
  },
  {
    question: "which ai clients work with kompyutah?",
    answer:
      "any client that supports remote mcp servers, such as claude desktop, claude code, cursor, codex, and chatgpt. add the kompyutah mcp url, https://kompyutah.com/mcp, and sign in with oauth.",
    chip: "bg-[var(--k-highlight-soft)]",
    chipBorder: "border-k-orange",
    chipText: "text-k-orange",
  },
  {
    question: "how does live browser vnc & human takeover work?",
    answer:
      "open your desktop page to watch the desktop live. click take over to use the mouse and keyboard yourself. while you hold control, the agent cannot click, type, or change files.",
    chip: "bg-[var(--k-aqua-top)]",
    chipBorder: "border-k-blue",
    chipText: "text-k-blue",
  },
  {
    question: "how is this different from running an agent on my laptop?",
    answer:
      "an agent on your laptop shares your mouse, keyboard, and files, and it stops when your laptop sleeps. kompyutah gives the agent its own cloud desktop that keeps its files across pauses.",
    chip: "bg-[var(--k-aqua-top)]",
    chipBorder: "border-[var(--k-aqua-mid)]",
    chipText: "text-k-deep-blue",
  },
  {
    question: "is it free to try? what happens if i hit the daily limit?",
    answer:
      "yes, and no card is needed. free gives you 1 cloud desktop, 1000 mcp tool calls per day, 1 snapshot, a live browser view, and a 7-day audit log. if you reach the daily limit, tool calls pause until the count resets.",
    chip: "bg-[var(--k-highlight-soft)]",
    chipBorder: "border-k-orange",
    chipText: "text-k-orange",
  },
  {
    question: "are paid plans available?",
    answer:
      "yes. personal is $19 a month by card, plus tax at checkout, or 74,000 $KOMP a month. team plans are coming later. free stays open with no card. cancel a card plan from billing settings; access lasts until the period you already paid for ends. refunds are on /legal/refunds.",
    chip: "bg-[var(--k-highlight-soft)]",
    chipBorder: "border-k-highlight",
    chipText: "text-k-traffic-yellow",
  },
]

const TOPICS = [
  { label: "getting started", color: "var(--k-success)" },
  { label: "privacy & data", color: "#FEBC2E" },
  { label: "agents & mcp", color: "var(--k-blue)" },
  { label: "live view & takeover", color: "var(--k-orange)" },
]

function FaqCard({
  item,
  index,
  open,
  onToggle,
}: {
  item: FaqItem
  index: number
  open: boolean
  onToggle: () => void
}) {
  return (
    <motion.div
      layout
      whileHover={{ y: -2 }}
      transition={SPRING_SNAPPY}
      className={`overflow-hidden rounded-lg border p-4 shadow-[0_10px_24px_#0000001F] transition-colors md:px-5 ${
        item.highlight
          ? "border-k-deep-blue bg-[linear-gradient(160deg,var(--k-aqua-top)_0%,var(--k-aqua-bot)_100%)]"
          : "border-k-border bg-k-surface shadow-[0_4px_12px_#00000014]"
      }`}
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex w-full cursor-pointer items-center justify-between gap-3 text-left"
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <span
            className={`flex h-6 w-7 shrink-0 items-center justify-center rounded-full border font-mono text-[10px] leading-none font-medium tracking-[-0.3px] ${item.chip} ${item.chipBorder} ${item.chipText}`}
          >
            {String(index + 1).padStart(2, "0")}
          </span>
          <span className="text-sm leading-[1.3] font-medium tracking-[-0.03em] text-k-ink">
            {item.question}
          </span>
        </span>
        <span
          className={`flex size-6 shrink-0 items-center justify-center rounded-full border transition-transform ${item.chip} ${item.chipBorder} ${item.chipText}`}
        >
          {open ? (
            <Minus className="size-3" aria-hidden />
          ) : (
            <Plus className="size-3" aria-hidden />
          )}
        </span>
      </button>

      <AnimatePresence initial={false}>
        {open ? (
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
            <p className="pt-3 text-[13px] leading-[1.5] tracking-[-0.03em] text-k-ink/75">
              {item.answer}
            </p>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </motion.div>
  )
}

export function FaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0)

  return (
    <section
      id="faq"
      className="relative overflow-hidden bg-k-surface landing-section"
    >
      <div className="landing-container relative">
        <SectionHead
          pill="♡ FAQ ♡"
          pillClass="border-k-highlight bg-k-highlight text-black/60"
          title="frequently asked questions"
          sub="answers about the desktop, privacy, and getting started."
          metaA="8 ANSWERS · UPDATED TODAY"
          metaB="ask us anything ♪"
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
            <PixelSticker kind="folder" className="rotate-[6deg]" />
          </FloatDeco>
          <ChromeStar
            size={24}
            className="absolute -top-3 left-2 hidden lg:block"
          />
          <ChromeStar
            size={18}
            className="absolute top-52 -right-2 hidden lg:block"
          />
          <Orbit
            color="var(--k-deep-blue)"
            className="-bottom-5 left-5 hidden md:block"
          />
          <Tape
            className="top-1 left-10 -rotate-[8deg]"
            color="var(--k-highlight)"
          />

          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-[300px_minmax(0,1fr)_minmax(0,1fr)]">
            <Reveal className="flex flex-col gap-4 md:col-span-2 lg:col-span-1">
              <div className="flex flex-col gap-3 rounded-2xl border border-k-deep-blue bg-[linear-gradient(160deg,var(--k-aqua-top)_0%,var(--k-aqua-mid)_100%)] p-6 shadow-[0_4px_12px_#00000014]">
                <span className="font-mono text-xs leading-none font-medium tracking-[-0.03em] text-k-deep-blue">
                  ( ˶ˆᗜˆ˵ ) ♪
                </span>
                <h3 className="text-2xl leading-[1.2] font-medium tracking-[-0.03em] text-k-ink">
                  still curious?
                </h3>
                <p className="text-[13px] leading-[1.5] tracking-[-0.03em] text-k-ink/75">
                  can&apos;t find what you&apos;re after? ask us anything — a
                  real human replies, usually within a few hours.
                </p>
                <Link
                  href="/links"
                  className="flex h-10 w-fit items-center gap-2 rounded-full border border-k-deep-blue bg-k-surface px-4 text-[13px] font-medium tracking-[-0.02em] text-k-ink shadow-[0_2px_2px_#0000001F] transition-transform hover:scale-[1.03] active:scale-95"
                >
                  reach out →
                </Link>
              </div>

              <div className="flex flex-col gap-3 rounded-2xl border border-k-border bg-k-surface p-5 shadow-[0_2px_2px_#0000001F]">
                <span className="font-mono text-[10px] leading-none font-medium tracking-[-0.3px] text-k-ink/50">
                  on this page
                </span>
                <span className="font-mono text-[11px] leading-none tracking-[-0.3px] text-k-ink/40">
                  8 answers · updated today
                </span>
                <div className="mt-1 flex flex-col gap-2.5">
                  {TOPICS.map((topic) => (
                    <span
                      key={topic.label}
                      className="flex items-center gap-2 text-[13px] leading-none font-medium tracking-[-0.02em] text-k-ink/75"
                    >
                      <span
                        className="block size-2 shrink-0 rounded-full"
                        style={{ background: topic.color }}
                      />
                      {topic.label}
                    </span>
                  ))}
                </div>
              </div>
            </Reveal>

            <motion.div
              initial={{ opacity: 0, y: 20, filter: "blur(6px)" }}
              whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              viewport={{ once: true, amount: 0.1 }}
              transition={{ ...SPRING_GENTLE, delay: 0.05 }}
              className="flex flex-col gap-4"
            >
              {FAQ_ITEMS.slice(0, 4).map((item, index) => (
                <FaqCard
                  key={item.question}
                  item={item}
                  index={index}
                  open={openIndex === index}
                  onToggle={() =>
                    setOpenIndex(openIndex === index ? null : index)
                  }
                />
              ))}
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 20, filter: "blur(6px)" }}
              whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              viewport={{ once: true, amount: 0.1 }}
              transition={{ ...SPRING_GENTLE, delay: 0.12 }}
              className="flex flex-col gap-4"
            >
              {FAQ_ITEMS.slice(4).map((item, index) => {
                const itemIndex = index + 4
                return (
                  <FaqCard
                    key={item.question}
                    item={item}
                    index={itemIndex}
                    open={openIndex === itemIndex}
                    onToggle={() =>
                      setOpenIndex(openIndex === itemIndex ? null : itemIndex)
                    }
                  />
                )
              })}
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  )
}
