"use client"

import { motion } from "motion/react"

import { Reveal } from "@/components/marketing/motion-primitives"
import { Draggable } from "@/components/marketing/sticker-drag"
import {
  ChromeStar,
  FloatDeco,
  FloatCard,
  Orbit,
  PixelSticker,
  SectionHead,
  Sparkle,
  Stamp,
  Tape,
} from "@/components/landing/section-bits"

type Line = { text: string; tone: "white" | "dim" | "green" }

const TERMINAL_LINES: Line[] = [
  { text: "$ kompyutah connect --agent claude", tone: "white" },
  {
    text: "→ tunnel established in 1.2s · session #4f2a",
    tone: "green",
  },
  { text: "", tone: "dim" },
  {
    text: '$ claude task "pull last week\'s invoices into a csv"',
    tone: "white",
  },
  { text: "  reading ~/projects/billing · 34 files", tone: "dim" },
  { text: "  writing invoices-2025-07.csv", tone: "dim" },
  {
    text: "  opening chrome · chases the missing statement",
    tone: "dim",
  },
  { text: "✓ done in 48s · desktop left open", tone: "green" },
  { text: "$ ▍", tone: "white" },
  { text: "$ open ~/projects/billing/invoices-2025-07.csv", tone: "white" },
  { text: "→ quick look · 12 rows · 4 columns", tone: "dim" },
  { text: "$ kompyutah snapshot --keep 7d", tone: "dim" },
]

const TABS = ["zsh", "agent.log", "notes.md"]

const VM_BARS = [8, 14, 10, 18, 12, 16, 9, 15, 11, 17]

const TONE_CLASS = {
  white: "text-white",
  dim: "text-white/60",
  green: "text-k-success",
} as const

export function TerminalSection() {
  return (
    <section
      id="terminal"
      className="relative overflow-hidden bg-k-surface landing-section"
    >
      <img
        aria-hidden
        src="/assets/landing/silhouette.jpeg"
        alt=""
        className="pointer-events-none absolute -top-[76px] right-6 hidden h-[372px] w-[420px] rotate-[-3deg] object-cover opacity-[0.14] mix-blend-multiply lg:block"
      />

      <div className="landing-container relative">
        <SectionHead
          pill="♪ TERMINAL ♪"
          pillClass="border-k-success bg-k-success-tint text-k-success"
          title="hand it a task, watch it land"
          sub="the agent works inside a real desktop, not a sandbox shell. files, browsers and logins are all there, and hana keeps an eye on the run."
        />

        <div className="landing-head-gap relative">
          <span className="pointer-events-none absolute -inset-x-2 -top-5 -bottom-2 hidden rounded-lg border border-k-success/65 lg:block" />
          <Draggable
            ariaHidden
            className="absolute top-[110px] right-[3%] z-30 hidden h-6 -rotate-2 items-center rounded-full border border-k-success bg-k-success-tint px-2.5 font-mono text-[10px] leading-none whitespace-nowrap text-k-success shadow-[0_2px_2px_#0000001F] lg:flex"
          >
            ♪ live run · live view
          </Draggable>
          <Draggable
            ariaHidden
            className="absolute right-0 bottom-[10%] z-30 hidden size-14 rotate-[5deg] items-center justify-center rounded-full border border-k-success bg-k-success-tint font-mono text-xs leading-none text-k-success shadow-[0_2px_2px_#0000001F] lg:flex"
          >
            &gt;w&lt;
          </Draggable>
          <Sparkle
            size={14}
            color="var(--k-orange)"
            className="absolute bottom-[2%] left-[61%] hidden md:block"
          />
          <Sparkle
            size={11}
            color="var(--k-orange)"
            className="absolute top-[16%] right-[12%] hidden md:block"
          />
          <Sparkle
            size={15}
            color="var(--k-orange)"
            className="absolute top-[58%] right-[2%] hidden md:block"
          />
          <FloatDeco className="top-1/2 -left-4 hidden lg:block" duration={7}>
            <Stamp
              label="SYS.OK"
              color="var(--k-success)"
              className="-rotate-4"
            />
          </FloatDeco>
          <FloatDeco
            className="top-14 -right-3 hidden lg:block"
            delay={0.8}
            duration={6.5}
          >
            <PixelSticker kind="cursor" className="rotate-[6deg]" />
          </FloatDeco>
          <ChromeStar
            size={26}
            className="absolute -top-3 left-4 hidden lg:block"
          />
          <ChromeStar
            size={18}
            className="absolute top-52 -right-2 hidden lg:block"
          />
          <Orbit
            color="var(--k-orange)"
            className="-bottom-5 left-5 hidden md:block"
          />
          <Tape
            className="top-1 left-10 -rotate-[8deg]"
            color="var(--k-aqua-mid)"
          />
          <Tape
            className="top-1 right-10 rotate-[8deg]"
            color="var(--k-highlight)"
          />

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
            <Reveal>
              <motion.div
                whileHover={{ y: -3 }}
                transition={{ type: "spring", stiffness: 320, damping: 26 }}
                className="relative overflow-hidden rounded-lg border border-black bg-[#181818] shadow-[0_10px_24px_#0000001F]"
              >
                <div className="flex h-[30px] items-center justify-between border-b border-black bg-[#2A2A2A] px-3">
                  <div className="flex items-center gap-2">
                    <span className="flex items-center gap-1">
                      <span className="block size-[7px] rounded-full bg-[#FF5F57]" />
                      <span className="block size-[7px] rounded-full bg-[#FEBC2E]" />
                      <span className="block size-[7px] rounded-full bg-[#28C840]" />
                    </span>
                    <span className="ml-0.5 font-mono text-[10px] leading-none text-white/60">
                      komp@cloud — zsh · 96x28
                    </span>
                  </div>
                  <span className="hidden font-mono text-[10px] leading-none text-white/60 sm:inline">
                    ⌥K to hand off ♪
                  </span>
                </div>

                <div className="flex h-[26px] items-center gap-0.5 border-b border-black bg-[#2A2A2A] px-2.5">
                  {TABS.map((tab, index) => (
                    <span
                      key={tab}
                      className={`flex h-[26px] items-center border-r border-black px-[11px] font-mono text-[10px] leading-none ${
                        index === 0 ? "text-white" : "text-white/60"
                      }`}
                    >
                      {tab}
                    </span>
                  ))}
                </div>

                <motion.div
                  initial="hidden"
                  whileInView="visible"
                  viewport={{ once: true, amount: 0.25 }}
                  variants={{
                    hidden: {},
                    visible: { transition: { staggerChildren: 0.055 } },
                  }}
                  className="flex flex-col gap-2 px-[18px] py-4 font-mono text-[11px] leading-[1.4]"
                >
                  {TERMINAL_LINES.map((line, index) => (
                    <motion.span
                      key={`${index}-${line.text}`}
                      variants={{
                        hidden: { opacity: 0, x: -8 },
                        visible: {
                          opacity: 1,
                          x: 0,
                          transition: { duration: 0.24 },
                        },
                      }}
                      className={`block break-words whitespace-pre-wrap ${TONE_CLASS[line.tone]}`}
                    >
                      {line.text === "$ ▍" ? (
                        <>
                          $ <span className="animate-pulse">▍</span>
                        </>
                      ) : (
                        line.text || "\u00A0"
                      )}
                    </motion.span>
                  ))}
                </motion.div>

                <div className="flex h-7 items-center justify-between border-t border-black bg-[#2A2A2A] px-3 font-mono text-[8px] leading-none text-white/60">
                  <span>bash · pid 4110 · 2 cpu · 1.5gb ram</span>
                  <span className="hidden sm:inline">4f2a · 17:41:08 ♪</span>
                </div>
              </motion.div>
            </Reveal>

            <div className="relative flex flex-col gap-5 sm:flex-row sm:items-start lg:flex-col">
              <FloatCard
                delay={0.15}
                duration={7.5}
                className="w-full sm:w-[232px] lg:w-full"
              >
                <div className="-rotate-[1.5deg] overflow-hidden rounded-[4px] border border-black bg-[#181818] shadow-[0_10px_24px_#0000001F]">
                  <div className="flex h-[22px] items-center justify-between border-b border-black bg-[#2A2A2A] px-2.5 font-mono text-[10px] leading-none">
                    <span className="text-white/60">
                      vm · 2 cpu · 1.5gb ram
                    </span>
                    <span className="text-k-success">online</span>
                  </div>
                  <div className="flex items-center gap-2 px-[9px] py-2">
                    <div className="flex h-[22px] items-end gap-[3px]">
                      {VM_BARS.map((height, index) => (
                        <motion.span
                          key={index}
                          animate={{
                            scaleY: [0.55, 1, 0.7, 0.9, 0.55],
                          }}
                          transition={{
                            duration: 2.4 + (index % 4) * 0.35,
                            delay: index * 0.08,
                            repeat: Infinity,
                            ease: "easeInOut",
                          }}
                          className="block w-1.5 origin-bottom rounded-[1.5px] bg-k-success"
                          style={{ height }}
                        />
                      ))}
                    </div>
                    <span className="font-mono text-[8px] leading-normal text-white/60">
                      32% · 2 cpu · 1.5gb
                    </span>
                  </div>
                </div>
              </FloatCard>

              <FloatCard
                delay={0.3}
                duration={8}
                className="w-full sm:w-[300px] lg:w-full"
              >
                <div className="relative overflow-hidden rounded-lg border border-k-border bg-k-surface shadow-[0_10px_24px_#0000001F]">
                  <img
                    src="/assets/landing/terminal-standee.jpeg"
                    alt="hana watching a running task on the cloud desktop"
                    className="aspect-[300/348] w-full object-cover object-top"
                  />
                  <div className="absolute inset-x-0 bottom-0 flex h-[30px] items-center gap-1.5 bg-k-surface px-2.5 font-mono text-[10px] leading-none text-k-ink/60">
                    <span className="block size-[5px] animate-pulse rounded-full bg-k-success" />
                    hana · watching run #4f2a
                  </div>
                </div>
              </FloatCard>

              <FloatCard
                delay={0.45}
                duration={6.5}
                className="w-full sm:w-[220px] lg:w-[196px]"
              >
                <div className="rotate-[4deg] border border-k-border bg-k-highlight px-3 py-2.5 text-black shadow-[0_4px_12px_#00000014]">
                  <p className="font-hand text-xl leading-none text-black">
                    swap the standee ♡
                  </p>
                  <p className="mt-1 font-mono text-[8px] leading-[1.4] text-black/75">
                    slot · 300 x 378 · any crew art fits the frame
                  </p>
                </div>
              </FloatCard>
            </div>
          </div>

          <Draggable
            ariaHidden
            className="absolute top-10 right-2 z-30 hidden w-fit font-mono text-[11px] leading-none text-k-blue lg:block"
          >
            <span className="inline-block rotate-[3deg]">( •̀ ω •́ )✧</span>
          </Draggable>
        </div>
      </div>
    </section>
  )
}
