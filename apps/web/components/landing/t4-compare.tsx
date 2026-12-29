"use client"

import { Check, X } from "lucide-react"
import { motion } from "motion/react"
import Link from "next/link"

import {
  Reveal,
  StaggerGroup,
  StaggerItem,
} from "@/components/marketing/motion-primitives"
import { FolderArcWave } from "@/components/landing/folder-arcs"
import { Draggable } from "@/components/marketing/sticker-drag"
import {
  ChromeStar,
  FloatDeco,
  Orbit,
  PixelSticker,
  SectionHead,
  Stamp,
  Tape,
} from "@/components/landing/section-bits"

const LAPTOP_POINTS = [
  "the agent shares your mouse and keyboard",
  "the agent can reach your personal files",
  "work stops when your laptop sleeps",
]

const CLOUD_POINTS = [
  "isolated, per-user cloud desktop",
  "saved logins and files, not yours",
  "watch or step in from any browser tab",
]

const THESIS_PARAGRAPHS = [
  "most computer-use agents run in one of two places today.",
  "they run on your own laptop, where they share your mouse, keyboard, and files. or they run in a blank cloud sandbox that forgets everything between tasks.",
  "we want every person to have one cloud desktop for their agents.",
  "that desktop keeps its files and logins, connects to your agent over one mcp url, and lets you watch or step in from your browser.",
  "kompyutah is in public preview. try it and tell us what you build.",
]

export function CompareSection() {
  return (
    <section
      id="how-it-works"
      className="relative overflow-hidden bg-[linear-gradient(180deg,var(--k-aqua-top)_0%,var(--k-paper-blue)_48%,var(--bg-surface)_100%)] landing-section"
    >
      <img
        aria-hidden
        src="/assets/landing/silhouette.jpeg"
        alt=""
        className="pointer-events-none absolute -top-16 right-0 hidden h-[372px] w-[420px] rotate-2 object-cover opacity-[0.14] mix-blend-multiply lg:block"
      />

      <div className="landing-container relative">
        <SectionHead
          pill="♡ THE POINT ♡"
          pillClass="border-k-highlight bg-k-highlight text-black/60"
          title="give the agent its own machine"
          sub="your laptop stays yours: the agent gets a desktop with its own mouse, its own files, and its own logins."
          metaA="2 PLACES AGENTS RUN TODAY"
          metaB="pick the one that sleeps less ♪"
        />

        <div className="landing-head-gap relative">
          <FloatDeco className="top-1/2 -left-4 hidden lg:block" duration={7}>
            <Stamp
              label="v1.0.exe"
              color="var(--k-blue)"
              className="-rotate-4"
            />
          </FloatDeco>
          <FloatDeco
            className="top-10 -right-3 hidden lg:block"
            delay={0.9}
            duration={6.5}
          >
            <PixelSticker kind="smiley" className="rotate-[5deg]" />
          </FloatDeco>
          <ChromeStar
            size={26}
            className="absolute top-4 -left-2 hidden lg:block"
          />
          <ChromeStar
            size={18}
            className="absolute top-56 right-2 hidden lg:block"
          />
          <Orbit
            color="var(--k-orange)"
            className="-bottom-5 left-5 hidden md:block"
          />

          <StaggerGroup stagger={0.1} className="grid gap-5 md:grid-cols-2">
            <StaggerItem>
              <motion.article
                whileHover={{ y: -4 }}
                transition={{ type: "spring", stiffness: 320, damping: 24 }}
                className="flex h-full flex-col gap-[18px] rounded-2xl border border-k-border bg-k-surface p-6 shadow-[0_4px_12px_#00000014] md:p-7"
              >
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-[20px] leading-none font-medium tracking-[-0.03em] text-k-ink">
                    on your laptop
                  </h3>
                  <span className="font-mono text-xs leading-none text-k-orange">
                    ( x_x )
                  </span>
                </div>
                <ul className="flex flex-col gap-3.5">
                  {LAPTOP_POINTS.map((point) => (
                    <li
                      key={point}
                      className="flex items-start gap-2.5 text-sm leading-[1.3] text-k-ink/60"
                    >
                      <X
                        className="mt-0.5 size-[15px] shrink-0 text-k-orange"
                        aria-hidden
                      />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </motion.article>
            </StaggerItem>

            <StaggerItem>
              <motion.article
                whileHover={{ y: -4 }}
                animate={{
                  backgroundPosition: ["0% 0%", "100% 100%", "0% 0%"],
                }}
                transition={{
                  y: { type: "spring", stiffness: 320, damping: 24 },
                  backgroundPosition: {
                    duration: 14,
                    repeat: Infinity,
                    ease: "easeInOut",
                  },
                }}
                className="flex h-full flex-col gap-[18px] rounded-2xl border border-k-deep-blue bg-[linear-gradient(140deg,var(--k-aqua-top)_0%,var(--k-aqua-mid)_40%,var(--k-aqua-bot)_75%,var(--k-aqua-top)_100%)] bg-[length:180%_180%] p-6 shadow-[0_4px_12px_#00000014] md:p-7"
              >
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-[20px] leading-none font-medium tracking-[-0.03em] text-k-deep-blue">
                    on kompyutah
                  </h3>
                  <span className="font-mono text-xs leading-none text-k-blue">
                    ( ^ ω ^ )
                  </span>
                </div>
                <ul className="flex flex-col gap-3.5">
                  {CLOUD_POINTS.map((point) => (
                    <li
                      key={point}
                      className="flex items-start gap-2.5 text-sm leading-[1.3] text-k-ink"
                    >
                      <Check
                        className="mt-0.5 size-[15px] shrink-0 text-k-success"
                        aria-hidden
                      />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </motion.article>
            </StaggerItem>
          </StaggerGroup>
        </div>

        {/* Thesis: a desktop, not a sandbox */}
        <div className="relative mt-20 md:mt-28">
          <img
            aria-hidden
            src="/assets/landing/silhouette-2.jpeg"
            alt=""
            className="pointer-events-none absolute top-[-18px] left-1/2 hidden h-[240px] w-[560px] rotate-[-1deg] object-cover opacity-[0.18] mix-blend-multiply md:block"
          />
          <SectionHead
            pill="♡ THE THESIS ♡"
            pillClass="border-k-highlight bg-k-highlight text-black/60"
            title="a desktop, not a sandbox"
            metaA="NOTES · FROM THE BUILDERS"
            metaB="public preview · v0.4 ♪"
          />

          <Reveal delay={0.1} className="relative z-10 mt-8">
            <FolderArcWave
              side="left"
              className="top-1/2 left-0 hidden -translate-y-1/2 xl:block"
            />
            <FolderArcWave
              side="right"
              className="top-1/2 right-0 hidden -translate-y-1/2 xl:block"
            />
            <Stamp
              label="SYS.OK"
              color="var(--k-success)"
              className="top-44 -left-4 hidden -rotate-4 lg:block"
            />
            <span className="pointer-events-none absolute inset-0 hidden rounded-lg border border-[#626262]/65 lg:block" />
            <div className="relative z-10 overflow-hidden rounded-2xl border border-k-border bg-k-surface p-6 shadow-[0_4px_12px_#00000014] md:p-10 xl:mx-[160px]">
              <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-11">
                <div className="flex flex-col gap-4">
                  {THESIS_PARAGRAPHS.map((paragraph, index) => (
                    <p
                      key={paragraph}
                      className={`text-[15px] leading-[1.55] md:text-base ${
                        index === 0 ? "text-k-ink" : "text-k-ink/60"
                      }`}
                    >
                      {paragraph}
                    </p>
                  ))}
                </div>

                <aside className="flex flex-col gap-4">
                  <Draggable
                    ariaHidden
                    className="-rotate-2 rounded-[4px] border border-k-highlight bg-k-highlight px-4 py-3.5 shadow-[0_4px_12px_#00000014] text-black"
                  >
                    <p className="font-hand text-xl leading-none text-black">
                      still in preview ^_^
                    </p>
                    <p className="mt-1.5 font-mono text-[8px] leading-[1.4] text-black/75">
                      free tier is open, no card, no waitlist. the crew is on
                      shift.
                    </p>
                  </Draggable>
                  <div className="flex flex-col gap-0.5 pl-1">
                    <span className="font-hand text-[40px] leading-[0.9] text-k-blue">
                      k
                    </span>
                    <span className="font-hand text-2xl leading-none text-k-ink">
                      kompyutah,
                    </span>
                    <span className="font-mono text-[10px] leading-normal text-k-ink/40">
                      builders · public preview ♪
                    </span>
                  </div>
                  <Link
                    href="/auth/sign-in?redirectTo=%2Fdesktop"
                    className="flex h-10 items-center justify-center rounded-full border border-[var(--k-deep-blue)] bg-[linear-gradient(180deg,var(--k-aqua-top)_0%,var(--k-aqua-2)_18%,var(--k-aqua-mid)_50%,var(--k-aqua-4)_80%,var(--k-aqua-bot)_100%)] px-5 text-sm font-medium tracking-[-0.03em] text-k-ink shadow-[0_10px_24px_#0000001F,inset_0_1px_1px_#FFFFFFCC] transition-transform hover:scale-[1.02] active:scale-95"
                  >
                    open your desktop
                  </Link>
                </aside>
              </div>
            </div>
            <ChromeStar
              size={24}
              className="absolute top-1/2 -left-3 hidden md:block"
            />
            <Tape
              className="-top-2 left-8 -rotate-[8deg]"
              color="var(--k-highlight)"
            />
            <Tape
              className="-top-2 right-8 rotate-[8deg]"
              color="var(--k-aqua-mid)"
            />
          </Reveal>
        </div>
      </div>
    </section>
  )
}
