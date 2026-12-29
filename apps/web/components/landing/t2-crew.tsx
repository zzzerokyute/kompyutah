"use client"

import { motion } from "motion/react"

import { Reveal, SPRING_SNAPPY } from "@/components/marketing/motion-primitives"
import { Draggable } from "@/components/marketing/sticker-drag"
import {
  ChromeStar,
  FloatDeco,
  FloatCard,
  Orbit,
  PixelSticker,
  SectionDots,
  SectionHead,
  Stamp,
  Tape,
} from "@/components/landing/section-bits"

const ROLES = [
  { label: "terminal", bg: "var(--k-highlight)", color: "#000000" },
  { label: "sign-ins", bg: "var(--k-aqua-mid)", color: "#000000" },
  { label: "docs", bg: "var(--k-success)", color: "#FFFFFF" },
]

export function CrewSection() {
  return (
    <section
      id="crew"
      className="relative overflow-hidden bg-[linear-gradient(135deg,var(--k-aqua-top)_0%,var(--bg-paper)_38%,var(--k-mist-blue)_68%,var(--k-cream-warm)_100%)] landing-section"
    >
      <SectionDots />
      <img
        aria-hidden
        src="/assets/landing/silhouette.jpeg"
        alt=""
        className="pointer-events-none absolute -top-16 right-0 hidden h-[372px] w-[420px] rotate-[-2deg] object-cover opacity-[0.14] mix-blend-multiply md:block"
      />

      <div className="landing-container relative">
        <SectionHead
          pill="♡ THE CREW ♡"
          pillClass="border-k-highlight bg-k-highlight text-black"
          title="three mascots, one shared desktop"
          sub="hana keeps the terminal tidy, yumi handles the sign-ins, mio rewrites the docs you never read. they share one persistent VM."
          metaA="SLOT 02 / 07 · CREW GALLERY ♡"
          metaB="1296 x 420 · art swaps anytime ♪"
        />

        <Reveal delay={0.1} className="landing-head-gap">
          <div className="relative">
            <FloatDeco className="-top-3 right-8 hidden md:block" duration={6}>
              <Draggable ariaHidden className="w-fit">
                <span className="flex h-6 -rotate-3 items-center rounded-full bg-k-highlight px-2.5 font-mono text-[10px] whitespace-nowrap text-black shadow-[0_2px_2px_#0000001F]">
                  ♡ say hi to hana
                </span>
              </Draggable>
            </FloatDeco>
            <FloatDeco
              className="-right-4 bottom-12 hidden lg:block"
              delay={1.1}
              duration={7}
            >
              <Draggable ariaHidden className="w-fit">
                <span className="flex size-13 rotate-4 items-center justify-center rounded-full bg-k-highlight font-mono text-base text-black shadow-[0_2px_2px_#0000001F]">
                  ♪
                </span>
              </Draggable>
            </FloatDeco>
            <FloatDeco
              className="top-1/2 -left-5 hidden lg:block"
              delay={0.7}
              duration={8}
            >
              <Stamp
                label="ONLINE 24/7"
                color="var(--k-success)"
                className="-rotate-3"
              />
            </FloatDeco>
            <FloatDeco
              className="top-15 -left-2 hidden md:block"
              delay={0.3}
              duration={6.5}
            >
              <PixelSticker kind="heart" className="rotate-[6deg]" />
            </FloatDeco>
            <ChromeStar
              size={24}
              className="absolute -top-4 -left-3 hidden lg:block"
            />
            <ChromeStar
              size={20}
              className="absolute top-56 -right-3 hidden lg:block"
            />
            <Orbit
              color="var(--k-blue)"
              className="-bottom-5 left-4 hidden md:block"
            />
            <Tape
              className="top-4 right-10 rotate-[7deg]"
              color="var(--k-highlight)"
            />
            <span className="pointer-events-none absolute inset-3 rounded-xl border border-k-highlight/65 md:inset-4" />

            <div className="relative overflow-hidden rounded-2xl border border-k-border bg-[#1739C8] shadow-[0_10px_24px_#0000001F]">
              <motion.img
                aria-hidden
                src="/assets/landing/crew-scenic.webp"
                alt=""
                animate={{ scale: [1.03, 1.1, 1.03] }}
                transition={{
                  duration: 22,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
                className="absolute inset-0 size-full object-cover"
              />
              <div className="absolute inset-0 bg-[linear-gradient(90deg,#2A6FB5F2_0%,#2A6FB5B8_42%,#7DB0DD33_72%,transparent_100%)]" />

              <div className="relative grid gap-8 p-6 md:p-9 lg:grid-cols-[minmax(0,520px)_minmax(0,1fr)] lg:items-center lg:gap-9 lg:p-10">
                <div className="flex flex-col gap-3">
                  <span className="font-mono text-[11px] leading-normal text-k-highlight">
                    GROUP POSE · 01 · 17:40
                  </span>
                  <h3 className="text-[clamp(1.6rem,2.5vw,2rem)] leading-[1.1] font-medium tracking-[-0.03em] text-white">
                    cheerful tech idol crew
                  </h3>
                  <p className="text-sm leading-[1.3] text-white">
                    one standee per mascot, one shared desktop. the crew turns
                    up in the terminal, the live view and the handoff prompt,
                    and never logs out.
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    {ROLES.map((role) => (
                      <span
                        key={role.label}
                        className="flex h-6 items-center rounded-full border px-2.5 font-mono text-[10px] leading-none whitespace-nowrap"
                        style={{
                          background: role.bg,
                          borderColor: role.bg,
                          color: role.color,
                        }}
                      >
                        {role.label}
                      </span>
                    ))}
                  </div>
                  <span className="mt-1 font-mono text-[10px] leading-normal text-white/60">
                    slot · 620 x 330 · replace with illustration &gt;w&lt;
                  </span>
                </div>

                <Draggable className="h-[220px] sm:h-[260px] lg:h-[330px]">
                  <motion.div
                    whileHover={{ y: -5, scale: 1.01 }}
                    transition={SPRING_SNAPPY}
                    className="relative h-full overflow-hidden rounded-lg border border-white/60 bg-white/10 shadow-[0_10px_30px_#0B1E4A40]"
                  >
                    <div className="absolute inset-x-0 top-0 z-10 flex h-[30px] items-center justify-between border-b border-k-border bg-k-surface px-3 font-mono text-[10px] leading-none text-k-ink/60">
                      <span>group_pose_01.png · 1400 x 780</span>
                      <span className="text-k-blue">&gt;w&lt; ♪</span>
                    </div>
                    <motion.img
                      src="/assets/landing/crew-pose.jpeg"
                      alt="The kompyutah crew: hana, yumi and mio posing together"
                      animate={{ scale: [1, 1.045, 1] }}
                      transition={{
                        duration: 13,
                        repeat: Infinity,
                        ease: "easeInOut",
                      }}
                      className="size-full object-cover pt-[30px]"
                    />
                  </motion.div>
                </Draggable>
              </div>
            </div>
          </div>
        </Reveal>

        <div className="mt-10 grid gap-4 sm:grid-cols-3">
          <FloatCard delay={0.1} className="h-full">
            <div className="flex h-full flex-col gap-2 rounded-xl border border-[var(--k-aqua-mid)] bg-k-surface/85 p-5 shadow-[0_4px_12px_#00000014] backdrop-blur-sm">
              <span className="font-mono text-[10px] leading-none text-k-ink/50">
                #01 · hana
              </span>
              <span className="text-base leading-[1.3] font-medium tracking-[-0.03em] text-k-ink">
                terminal, builds &amp; pr triage
              </span>
              <span className="text-[13px] leading-[1.4] text-k-ink/55">
                keeps the shell tidy and the overnight runs moving.
              </span>
            </div>
          </FloatCard>
          <FloatCard delay={0.2} duration={7.5} className="h-full">
            <div className="flex h-full flex-col gap-2 rounded-xl border border-k-highlight bg-[var(--k-yellow-soft)] p-5 shadow-[0_4px_12px_#00000014]">
              <span className="font-mono text-[10px] leading-none text-k-ink/50">
                #02 · yumi
              </span>
              <span className="text-base leading-[1.3] font-medium tracking-[-0.03em] text-k-ink">
                sign-ins, 2fa &amp; handoffs
              </span>
              <span className="text-[13px] leading-[1.4] text-k-ink/55">
                handles the logins you never want to type yourself.
              </span>
            </div>
          </FloatCard>
          <FloatCard delay={0.3} duration={6.5} className="h-full">
            <div className="flex h-full flex-col gap-2 rounded-xl border border-k-success bg-k-success-tint p-5 shadow-[0_4px_12px_#00000014]">
              <span className="font-mono text-[10px] leading-none text-k-ink/50">
                #04 · mio
              </span>
              <span className="text-base leading-[1.3] font-medium tracking-[-0.03em] text-k-ink">
                docs &amp; research notes
              </span>
              <span className="text-[13px] leading-[1.4] text-k-ink/55">
                rewrites the docs you never read, in the same home folder.
              </span>
            </div>
          </FloatCard>
        </div>
      </div>
    </section>
  )
}
