"use client"

import { motion, useScroll, useSpring, useTransform } from "motion/react"
import { useRef } from "react"

import {
  Reveal,
  SPRING_BOUNCY,
  SPRING_GENTLE,
  VIEWPORT_ONCE,
} from "@/components/marketing/motion-primitives"

const LEFT_ARC_FOLDERS = [
  { x: 18, y: 150, color: "#c4b5fd", opacity: 0.45 },
  { x: 36, y: 112, color: "#d8b4fe", opacity: 0.55 },
  { x: 58, y: 78, color: "#f0abfc", opacity: 0.65 },
  { x: 84, y: 50, color: "#f9a8d4", opacity: 0.78 },
  { x: 114, y: 30, color: "#fda4af", opacity: 0.88 },
  { x: 148, y: 18, color: "#fca5a5", opacity: 0.95 },
] as const

const RIGHT_ARC_FOLDERS = [
  { x: 18, y: 18, color: "#86efac", opacity: 0.95 },
  { x: 52, y: 30, color: "#bef264", opacity: 0.88 },
  { x: 84, y: 50, color: "#d9f99d", opacity: 0.78 },
  { x: 114, y: 78, color: "#fde047", opacity: 0.65 },
  { x: 140, y: 112, color: "#fcd34d", opacity: 0.52 },
  { x: 160, y: 150, color: "#fed7aa", opacity: 0.38 },
] as const

function FolderArc({
  folders,
}: {
  folders: readonly { x: number; y: number; color: string; opacity: number }[]
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 216 210"
      className="h-[190px] w-[195px] overflow-visible"
    >
      {folders.map((item, idx) => (
        <g key={idx} transform={`translate(${item.x}, ${item.y})`}>
          <motion.g
            initial={{ opacity: 0, scale: 0.7 }}
            whileInView={{ opacity: item.opacity, scale: 1 }}
            viewport={VIEWPORT_ONCE}
            transition={{ ...SPRING_BOUNCY, delay: idx * 0.055 }}
            style={{ transformOrigin: "23px 20px" }}
          >
            <path
              d="M2 8 C2 4.5 4.5 2 8 2 H18 L22 6 H38 C41.5 6 44 8.5 44 12 V32 C44 35.5 41.5 38 38 38 H8 C4.5 38 2 35.5 2 32 Z"
              fill={item.color}
              stroke="rgba(22, 27, 34, 0.12)"
              strokeWidth="1"
            />
            <rect
              x="4"
              y="10"
              width="38"
              height="2"
              rx="1"
              fill="rgba(255,255,255,0.45)"
            />
          </motion.g>
        </g>
      ))}
    </svg>
  )
}

export function ThesisNote() {
  const sectionRef = useRef<HTMLElement>(null)
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start end", "end start"],
  })
  const leftY = useSpring(
    useTransform(scrollYProgress, [0, 1], [18, -24]),
    SPRING_GENTLE
  )
  const rightY = useSpring(
    useTransform(scrollYProgress, [0, 1], [-14, 22]),
    SPRING_GENTLE
  )

  return (
    <section ref={sectionRef} className="relative overflow-x-clip py-20">
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        <Reveal className="mb-8 text-center">
          <span className="pill-badge">the thesis</span>
        </Reveal>

        <div className="relative mx-auto max-w-4xl">
          {/* Cascading rainbow folder trails flanking the Notes window */}
          <motion.div
            style={{ y: leftY }}
            className="pointer-events-none absolute top-14 -left-10 hidden lg:block"
          >
            <FolderArc folders={LEFT_ARC_FOLDERS} />
          </motion.div>
          <motion.div
            style={{ y: rightY }}
            className="pointer-events-none absolute top-14 -right-10 hidden lg:block"
          >
            <FolderArc folders={RIGHT_ARC_FOLDERS} />
          </motion.div>

          <Reveal y={22} scale={0.98}>
            <div className="os-window relative z-10 mx-auto max-w-lg overflow-hidden">
              <div className="notes-header flex items-center justify-between px-4 py-2.5">
                <div className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full bg-[#ff5f57]" />
                  <span className="size-2.5 rounded-full bg-[#febc2e]" />
                  <span className="size-2.5 rounded-full bg-[#28c840]" />
                </div>
                <span className="font-mono text-[11px] font-medium text-[var(--fg-muted)]">
                  notes
                </span>
                <span className="w-10" aria-hidden="true" />
              </div>

              <div className="space-y-4 p-6 text-[15px] leading-relaxed text-[var(--fg-muted)] sm:p-8 sm:text-base">
                <p>
                  we all have access to the same frontier models, yet most
                  computer-use agents still run in two broken ways.
                </p>
                <p>
                  either they hijack your personal laptop, or they boot into
                  blank ephemeral sandboxes with zero memory.
                </p>
                <p>
                  we want to give every person one dedicated cloud desktop so
                  agents can{" "}
                  <span className="highlight-marker font-medium text-[var(--fg-ink)]">
                    break out of fighting your laptop and blank ephemeral
                    sandboxes.
                  </span>
                </p>
                <p>
                  one machine that stays signed in, connects over one mcp url,
                  and lets you take the wheel live in your browser.
                </p>
                <p>
                  it&apos;s early — try what we have today and let us know what
                  you build.
                  <span
                    aria-hidden="true"
                    className="cursor-blink ml-0.5 inline-block h-4 w-[1.5px] translate-y-0.5 bg-[var(--accent-cobalt)]"
                  />
                </p>

                <div className="flex items-center justify-between pt-4">
                  <div className="flex items-center gap-2.5">
                    <div className="flex size-9 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-chrome)] font-mono text-xs font-semibold text-[var(--fg-ink)]">
                      k
                    </div>
                    <div className="leading-tight">
                      <div className="text-xs font-medium text-[var(--fg-ink)]">
                        kompyutah,
                      </div>
                      <div className="font-mono text-[11px] text-[var(--fg-muted)]">
                        builders
                      </div>
                    </div>
                  </div>

                  <span className="font-note -rotate-3 text-3xl font-bold text-[var(--fg-ink)] select-none">
                    kompyutah
                  </span>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  )
}
