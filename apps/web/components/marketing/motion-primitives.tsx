"use client"

import { motion, type Transition, type Variants } from "motion/react"

export const SPRING_SNAPPY: Transition = {
  type: "spring",
  stiffness: 460,
  damping: 32,
  mass: 0.8,
}

export const SPRING_GENTLE: Transition = {
  type: "spring",
  stiffness: 260,
  damping: 28,
  mass: 0.9,
}

export const SPRING_BOUNCY: Transition = {
  type: "spring",
  stiffness: 360,
  damping: 20,
  mass: 0.75,
}

export const VIEWPORT_ONCE = {
  once: true,
  amount: 0.16,
} as const

export function Reveal({
  children,
  className,
  delay = 0,
  y = 18,
  x = 0,
  scale = 1,
}: {
  children: React.ReactNode
  className?: string
  delay?: number
  y?: number
  x?: number
  scale?: number
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y, x, scale, filter: "blur(8px)" }}
      whileInView={{ opacity: 1, y: 0, x: 0, scale: 1, filter: "blur(0px)" }}
      viewport={VIEWPORT_ONCE}
      transition={{ ...SPRING_GENTLE, delay }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

export function StaggerGroup({
  children,
  className,
  stagger = 0.06,
  delayChildren = 0,
}: {
  children: React.ReactNode
  className?: string
  stagger?: number
  delayChildren?: number
}) {
  const variants: Variants = {
    hidden: {},
    visible: {
      transition: {
        staggerChildren: stagger,
        delayChildren,
      },
    },
  }

  return (
    <motion.div
      variants={variants}
      initial="hidden"
      whileInView="visible"
      viewport={VIEWPORT_ONCE}
      className={className}
    >
      {children}
    </motion.div>
  )
}

const staggerItemVariants: Variants = {
  hidden: { opacity: 0, y: 18, scale: 0.98, filter: "blur(6px)" },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    filter: "blur(0px)",
    transition: SPRING_GENTLE,
  },
}

export function StaggerItem({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  return (
    <motion.div variants={staggerItemVariants} className={className}>
      {children}
    </motion.div>
  )
}

export function SpringHover({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  return (
    <motion.div
      whileHover={{ y: -4, scale: 1.01 }}
      whileTap={{ scale: 0.99 }}
      transition={SPRING_SNAPPY}
      className={className}
    >
      {children}
    </motion.div>
  )
}

export function SpringTap({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  return (
    <motion.div
      whileHover={{ y: -1.5, scale: 1.02 }}
      whileTap={{ scale: 0.96, y: 1 }}
      transition={SPRING_SNAPPY}
      className={className}
    >
      {children}
    </motion.div>
  )
}
