"use client"

import { motion } from "motion/react"
import Link from "next/link"
import { useState } from "react"

import { Reveal, SPRING_SNAPPY } from "@/components/marketing/motion-primitives"
import { Draggable } from "@/components/marketing/sticker-drag"
import {
  ChromeStar,
  FloatDeco,
  Orbit,
  PixelSticker,
  Sparkle,
  Stamp,
  Tape,
} from "@/components/landing/section-bits"
import {
  copyPromptLabel,
  runCopyPrompt,
  type CopyPromptPhase,
} from "@/lib/agent-prompt"

export function CtaSection({ prompt }: { prompt: string }) {
  const [phase, setPhase] = useState<CopyPromptPhase>("idle")

  function copyPrompt() {
    void runCopyPrompt({
      prompt,
      writeText: (value) => navigator.clipboard.writeText(value),
      setPhase,
      schedule: (reset, delayMs) => window.setTimeout(reset, delayMs),
    })
  }

  return (
    <section className="relative overflow-hidden bg-[linear-gradient(135deg,#EDF4FF59_0%,var(--bg-paper)_45%,var(--k-cream-warm)_100%)] landing-section">
      <div className="landing-container relative">
        <Reveal>
          <div className="relative">
            <FloatDeco className="top-1/2 -left-4 hidden lg:block" duration={7}>
              <Stamp
                label="EST.2026"
                color="var(--k-orange)"
                className="-rotate-3"
              />
            </FloatDeco>
            <FloatDeco
              className="-bottom-4 -right-3 hidden lg:block"
              delay={0.9}
              duration={6.5}
            >
              <PixelSticker kind="smiley" className="rotate-[5deg]" />
            </FloatDeco>
            <ChromeStar
              size={26}
              className="absolute -top-4 left-4 hidden lg:block"
            />
            <ChromeStar
              size={22}
              className="absolute -top-4 right-4 hidden lg:block"
            />
            <Orbit
              color="var(--k-blue)"
              className="bottom-8 -left-5 hidden md:block"
            />
            <Tape
              className="-top-2 left-12 -rotate-[8deg]"
              color="var(--k-highlight)"
            />
            <Tape
              className="-top-2 right-12 rotate-[8deg]"
              color="var(--k-aqua-mid)"
            />
            <span className="pointer-events-none absolute inset-3 z-10 hidden rounded-lg border border-k-highlight/65 md:block" />

            <div className="relative overflow-hidden rounded-2xl border border-k-border bg-[#1E2A78] shadow-[0_10px_24px_#0000001F]">
              <motion.img
                aria-hidden
                src="/assets/landing/cta-scenic.jpeg"
                alt=""
                animate={{ scale: [1.03, 1.12, 1.03] }}
                transition={{
                  duration: 26,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
                className="absolute inset-0 size-full object-cover"
              />
              <div className="absolute inset-0 bg-[linear-gradient(90deg,#221898F2_0%,#1E4FC4CC_42%,#FF660026_72%,transparent_100%)]" />
              <div className="absolute inset-0 bg-[#0A0F3D]/25" />

              <div className="relative grid gap-10 p-7 md:p-11 lg:grid-cols-[minmax(0,600px)_minmax(0,420px)] lg:items-center lg:justify-between lg:p-12">
                <div className="flex flex-col gap-3.5">
                  <span className="font-mono text-[11px] leading-none text-k-highlight">
                    READY WHEN YOU ARE
                  </span>
                  <h2 className="text-[clamp(1.9rem,3.3vw,2.5rem)] leading-[1.1] font-medium tracking-[-0.03em] text-white">
                    shut the laptop. the desktop stays awake.
                  </h2>
                  <p className="max-w-[480px] text-[15px] leading-[1.5] text-white md:text-base">
                    open a cloud desktop in about four seconds, hand your agent
                    the keys, and come back to exactly where you left it.
                  </p>

                  <div className="mt-2 flex flex-wrap items-center gap-3">
                    <motion.div
                      whileHover={{ y: -2, scale: 1.03 }}
                      whileTap={{ scale: 0.96 }}
                      transition={SPRING_SNAPPY}
                    >
                      <Link
                        href="/auth/sign-in?redirectTo=%2Fdesktop"
                        className="flex h-10 items-center justify-center rounded-full border border-k-deep-blue bg-[linear-gradient(180deg,var(--k-aqua-top)_0%,var(--k-aqua-2)_18%,var(--k-aqua-mid)_50%,var(--k-aqua-4)_80%,var(--k-aqua-bot)_100%)] px-5 text-base font-medium tracking-[-0.03em] whitespace-nowrap text-k-ink shadow-[0_10px_24px_#00000033,inset_0_1px_1px_#FFFFFFCC]"
                      >
                        get kompyutah
                      </Link>
                    </motion.div>
                    <motion.button
                      type="button"
                      onClick={copyPrompt}
                      whileHover={{ y: -2, scale: 1.03 }}
                      whileTap={{ scale: 0.96 }}
                      transition={SPRING_SNAPPY}
                      className="flex h-10 items-center justify-center rounded-full border border-white/40 bg-[linear-gradient(180deg,#2B2B2B99_0%,#1C1C1C8C_45%,#262626A6_100%)] px-5 text-base font-medium tracking-[-0.03em] whitespace-nowrap text-white shadow-[0_10px_24px_#00000024,inset_0_1px_1px_#FFFFFF66] backdrop-blur-[10px]"
                    >
                      {copyPromptLabel(phase) === "copy prompt"
                        ? "copy the prompt"
                        : copyPromptLabel(phase)}
                    </motion.button>
                  </div>

                  <span className="mt-1 font-mono text-[10px] leading-normal text-white/60">
                    free to try · no card needed · live vnc in the browser
                  </span>
                </div>

                <div className="relative hidden h-[288px] w-full max-w-[420px] justify-self-end lg:block">
                  <FloatDeco
                    className="top-4 right-4 hidden lg:block"
                    duration={7}
                  >
                    <Draggable ariaHidden className="w-[106px]">
                      <div className="flex w-[106px] rotate-4 flex-col items-center gap-[5px]">
                        <div
                          className="size-[86px] rounded-full border-2 border-k-deep-blue bg-cover bg-center shadow-[0_4px_12px_#00000014]"
                          style={{
                            backgroundImage:
                              "url('/assets/landing/badge-yumi.jpeg')",
                          }}
                        />
                        <span className="flex items-center rounded-full border border-k-border bg-k-surface px-[7px] py-[2px] font-mono text-[8px] leading-normal whitespace-nowrap text-k-ink/60">
                          #02 yumi · sign-ins ♡
                        </span>
                      </div>
                    </Draggable>
                  </FloatDeco>
                  <Sparkle
                    twinkle
                    size={18}
                    color="var(--k-highlight)"
                    className="top-[84px] left-[180px]"
                  />
                  <Sparkle
                    twinkle
                    delay={0.6}
                    size={13}
                    color="var(--k-highlight)"
                    className="top-[190px] left-10"
                  />
                  <Sparkle
                    twinkle
                    delay={1.1}
                    size={15}
                    color="var(--k-highlight)"
                    className="top-[230px] right-8"
                  />
                  <Sparkle
                    twinkle
                    delay={1.6}
                    size={11}
                    color="var(--k-highlight)"
                    className="top-12 left-2"
                  />
                  <Draggable
                    ariaHidden
                    className="absolute bottom-3 left-24 z-30 w-fit font-mono text-[11px] leading-none whitespace-nowrap text-white"
                  >
                    <span className="block -rotate-4">
                      ( ˶ˆᗜˆ˵ ) see you in there
                    </span>
                  </Draggable>
                </div>
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  )
}
