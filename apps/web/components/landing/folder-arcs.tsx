"use client"

import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react"
import { useRef } from "react"

import {
  SPRING_BOUNCY,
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

export function FolderArcWave({
  side,
  className,
}: {
  side: "left" | "right"
  className?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const reduceMotion = useReducedMotion()
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  })
  const scrollY = useSpring(
    useTransform(
      scrollYProgress,
      [0, 1],
      side === "left" ? [14, -14] : [-14, 14]
    ),
    { stiffness: 90, damping: 22 }
  )
  const folders = side === "left" ? LEFT_ARC_FOLDERS : RIGHT_ARC_FOLDERS

  return (
    <motion.div
      ref={ref}
      aria-hidden
      style={{ y: scrollY }}
      className={`pointer-events-none absolute z-0 ${className ?? ""}`}
    >
      <svg
        viewBox="0 0 216 210"
        className="h-[156px] w-[160px] overflow-visible"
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
              <motion.g
                animate={
                  reduceMotion
                    ? undefined
                    : {
                        y: [0, -11, 4, 0],
                        rotate: [-2.4, 2.4, -2.4],
                      }
                }
                transition={{
                  y: {
                    duration: 3.2 + idx * 0.16,
                    delay: idx * 0.16,
                    repeat: Infinity,
                    ease: "easeInOut",
                  },
                  rotate: {
                    duration: 3.8 + idx * 0.14,
                    delay: idx * 0.16,
                    repeat: Infinity,
                    ease: "easeInOut",
                  },
                }}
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
            </motion.g>
          </g>
        ))}
      </svg>
    </motion.div>
  )
}
