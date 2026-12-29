"use client"

import { motion } from "motion/react"
import { cloneElement, isValidElement } from "react"

import { Reveal, SPRING_GENTLE } from "@/components/marketing/motion-primitives"
import {
  Draggable,
  type StickerFloat,
} from "@/components/marketing/sticker-drag"

export function SectionHead({
  pill,
  pillClass,
  title,
  sub,
  subExtra,
  metaA,
  metaB,
  marquee = false,
}: {
  pill: string
  pillClass?: string
  title: string
  sub?: string
  subExtra?: string
  metaA?: string
  metaB?: string
  marquee?: boolean
}) {
  return (
    <div className="relative z-10 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
      <Reveal className="max-w-[820px]">
        <span
          className={`inline-flex h-7 items-center rounded-full border px-3 text-xs leading-none font-medium tracking-[-0.32px] ${
            pillClass ?? "border-k-highlight bg-k-highlight text-black/60"
          }`}
        >
          {pill}
        </span>
        {marquee ? (
          <>
            <h2 className="sr-only">{title}</h2>
            <div className="landing-marquee-mask relative mt-3.5 overflow-hidden">
              <div className="landing-marquee flex w-max items-center whitespace-nowrap">
                {[0, 1, 2, 3].map((copy) => (
                  <span
                    key={copy}
                    aria-hidden
                    className="landing-h2 flex shrink-0 items-center gap-8 pr-8 text-k-ink"
                  >
                    {title}
                    <span className="text-[0.55em] text-k-blue/45">✦</span>
                  </span>
                ))}
              </div>
            </div>
          </>
        ) : (
          <h2 className="landing-h2 mt-3.5 text-k-ink">{title}</h2>
        )}
        {sub ? (
          <p className="mt-3.5 max-w-[660px] text-[15px] leading-[1.5] text-k-ink/60 md:text-base">
            {sub}
          </p>
        ) : null}
        {subExtra ? (
          <p className="mt-2 font-mono text-[11px] leading-normal text-k-blue">
            {subExtra}
          </p>
        ) : null}
      </Reveal>
      {metaA || metaB ? (
        <Reveal
          delay={0.1}
          className="hidden max-w-[360px] shrink-0 flex-col items-end gap-1 text-right font-mono text-[11px] leading-normal md:flex"
        >
          {metaA ? <span className="text-k-ink/40">{metaA}</span> : null}
          {metaB ? <span className="text-k-blue">{metaB}</span> : null}
        </Reveal>
      ) : null}
    </div>
  )
}

export function FloatDeco({
  children,
  className,
  delay = 0,
  duration = 6,
  distance = 7,
  wiggle = 1.4,
}: {
  children: React.ReactElement<{
    className?: string
    float?: StickerFloat
  }>
  className?: string
  delay?: number
  duration?: number
  distance?: number
  wiggle?: number
}) {
  if (!isValidElement(children)) return null
  return cloneElement(children, {
    className: `absolute z-20 ${className ?? ""} ${children.props.className ?? ""}`,
    float: { delay, duration, distance, wiggle },
  })
}

export function Shine() {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-full"
    >
      <motion.span
        className="absolute top-0 -left-1/3 h-full w-1/3 -skew-x-12 bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.55),transparent)]"
        animate={{ x: ["0%", "480%"] }}
        transition={{
          duration: 2.4,
          repeat: Infinity,
          repeatDelay: 2.8,
          ease: "easeInOut",
        }}
      />
    </span>
  )
}

export function ChromeStar({
  size = 26,
  className,
  float,
}: {
  size?: number
  className?: string
  float?: StickerFloat
}) {
  return (
    <Draggable ariaHidden float={float} className={`z-30 ${className ?? ""}`}>
      <img
        src="/assets/hero/icons/chrome-sparkle-large.svg"
        alt=""
        width={size}
        height={size}
        className="block max-w-none"
        style={{ width: size, height: size }}
      />
    </Draggable>
  )
}

export function Sparkle({
  size = 14,
  color = "var(--k-highlight)",
  className,
  twinkle = false,
  delay = 0,
  float,
}: {
  size?: number
  color?: string
  className?: string
  twinkle?: boolean
  delay?: number
  float?: StickerFloat
}) {
  const svg = (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className="overflow-visible"
      style={{ width: size, height: size }}
    >
      <path
        d="M12 0c.9 7.6 4.4 11.1 12 12-7.6 .9-11.1 4.4-12 12-.9-7.6-4.4-11.1-12-12 7.6-.9 11.1-4.4 12-12z"
        fill={color}
      />
    </svg>
  )
  if (!twinkle) {
    return (
      <Draggable
        ariaHidden
        float={float}
        className={`z-30 inline-flex overflow-visible ${className ?? ""}`}
      >
        {svg}
      </Draggable>
    )
  }
  return (
    <Draggable
      ariaHidden
      float={float}
      className={`absolute z-30 inline-flex ${className ?? ""}`}
    >
      <motion.span
        aria-hidden
        className="inline-flex"
        animate={{ scale: [1, 1.25, 1], opacity: [0.65, 1, 0.65] }}
        transition={{
          duration: 2.6 + delay,
          delay,
          repeat: Infinity,
          ease: "easeInOut",
        }}
      >
        {svg}
      </motion.span>
    </Draggable>
  )
}

export function Stamp({
  label,
  color = "var(--k-success)",
  className,
  float,
}: {
  label: string
  color?: string
  className?: string
  float?: StickerFloat
}) {
  return (
    <Draggable
      ariaHidden
      float={float}
      className={`absolute z-30 flex h-[22px] items-center gap-[5px] rounded-full bg-k-surface px-[9px] font-mono text-[8px] leading-none font-medium tracking-[0.6px] whitespace-nowrap text-k-deep-blue shadow-[1px_3px_4px_#22189826] ${
        className ?? ""
      }`}
      style={{
        outline: `1px solid ${color}`,
        outlineOffset: "-0.5px",
      }}
    >
      <span
        className="block size-[5px] shrink-0 rounded-full"
        style={{ background: color }}
      />
      {label}
    </Draggable>
  )
}

export function Orbit({
  color = "var(--k-blue)",
  className,
  float,
}: {
  color?: string
  className?: string
  float?: StickerFloat
}) {
  return (
    <Draggable
      ariaHidden
      float={float}
      className={`absolute z-30 h-[26px] w-[68px] rotate-[-8deg] ${className ?? ""}`}
    >
      <span
        className="absolute inset-0 rounded-full"
        style={{ border: `1px solid ${color}` }}
      />
      <span className="absolute top-px left-[52px] block size-[5px] rounded-full border-[0.6px] border-k-deep-blue bg-k-highlight" />
    </Draggable>
  )
}

export function Tape({
  color = "var(--k-highlight)",
  className,
  float,
}: {
  color?: string
  className?: string
  float?: StickerFloat
}) {
  return (
    <Draggable
      ariaHidden
      float={float}
      className={`absolute z-30 ${className ?? ""}`}
    >
      <span
        className="block h-[13px] w-12 opacity-70 shadow-[0_2px_2px_#00000014]"
        style={{ background: color }}
      />
    </Draggable>
  )
}

export function PixelSticker({
  kind,
  className,
  float,
}: {
  kind: "heart" | "folder" | "smiley" | "cursor" | "floppy" | "hourglass"
  className?: string
  float?: StickerFloat
}) {
  return (
    <Draggable
      ariaHidden
      float={float}
      className={`relative z-30 size-8 rounded-[2px] bg-k-surface shadow-[1px_3px_4px_#22189826] [outline:1px_solid_var(--k-deep-blue)] [outline-offset:-0.5px] ${
        className ?? ""
      }`}
    >
      {kind === "heart" ? (
        <svg
          viewBox="0 0 20 18"
          className="absolute top-[7px] left-[6px] h-[18px] w-5"
        >
          <path
            d="M0 0h6v4h8v-4h6v10h-4v4h-4v4h-4v-4h-4v-4h-4z"
            fill="var(--k-orange)"
          />
        </svg>
      ) : null}
      {kind === "folder" ? (
        <svg
          viewBox="0 0 22 17"
          className="absolute top-2 left-[5px] h-[17px] w-[22px]"
        >
          <path d="M0 0h9v4h13v13h-22z" fill="var(--k-blue)" />
          <rect x="2" y="6" width="18" height="2" fill="var(--k-aqua-top)" />
        </svg>
      ) : null}
      {kind === "smiley" ? (
        <>
          <svg
            viewBox="0 0 20 20"
            className="absolute top-[6px] left-[6px] size-5"
          >
            <path
              d="M4 0h12v4h4v12h-4v4h-12v-4h-4v-12h4z"
              fill="var(--k-highlight)"
            />
          </svg>
          <svg
            viewBox="0 0 12 11"
            className="absolute top-[10px] left-[10px] h-[11px] w-3"
          >
            <path
              d="M0 0h3v4h-3zM9 0h3v4h-3zM2 7h2v2h4v-2h2v4h-8z"
              fill="var(--k-deep-blue)"
            />
          </svg>
        </>
      ) : null}
      {kind === "cursor" ? (
        <svg
          viewBox="0 0 18 22"
          className="absolute top-[5px] left-[7px] h-[22px] w-[18px]"
        >
          <path
            d="M0 0h4.5v4h4.5v4h4.5v4h4.5v4h-6.75v4h4.5v2h-4.5v-4h-4.5v4h-2.25v-6h-4.5z"
            fill="var(--k-highlight)"
          />
        </svg>
      ) : null}
      {kind === "floppy" ? (
        <>
          <span className="absolute top-[5px] left-[6px] block h-[22px] w-5 bg-k-deep-blue" />
          <span className="absolute top-[5px] left-[11px] block h-[7px] w-2.5 bg-k-surface" />
          <span className="absolute top-[17px] left-[9px] block h-2 w-3.5 bg-k-aqua-top" />
          <span className="absolute top-[19px] left-[11px] block h-0.5 w-2 bg-k-deep-blue" />
        </>
      ) : null}
      {kind === "hourglass" ? (
        <svg
          viewBox="0 0 16 22"
          className="absolute top-[5px] left-2 h-[22px] w-4"
        >
          <path
            d="M0 0h16v4h-4v4h-2v4h2v4h4v6h-16v-6h4v-4h2v-4h-2v-4h-4zM4 4v2h8v-2zM6 16l2-3 2 3v2h-4z"
            fill="var(--k-blue)"
          />
        </svg>
      ) : null}
    </Draggable>
  )
}

export function SectionDots({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute inset-0 opacity-[0.35] ${className ?? ""}`}
      style={{
        backgroundImage:
          "radial-gradient(var(--k-aqua-mid) 1px, transparent 1.2px)",
        backgroundSize: "22px 22px",
      }}
    />
  )
}

export function FloatCard({
  children,
  className,
  delay = 0,
  duration = 7,
}: {
  children: React.ReactNode
  className?: string
  delay?: number
  duration?: number
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ ...SPRING_GENTLE, delay }}
      className={className}
    >
      <motion.div
        animate={{ y: [0, -6, 0] }}
        transition={{
          duration,
          delay,
          repeat: Infinity,
          ease: "easeInOut",
        }}
        className="h-full w-full"
      >
        <Draggable className="h-full w-full">{children}</Draggable>
      </motion.div>
    </motion.div>
  )
}
