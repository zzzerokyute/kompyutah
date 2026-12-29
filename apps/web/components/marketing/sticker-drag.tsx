"use client"

import { animate, motion, useMotionValue } from "motion/react"
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react"

export type StickerFloat = {
  delay?: number
  duration?: number
  distance?: number
  wiggle?: number
}

type StickerContextValue = {
  resetKey: number
  dirty: boolean
  reset: () => void
  markDirty: () => void
  bringToFront: () => number
}

const StickerResetContext = createContext<StickerContextValue>({
  resetKey: 0,
  dirty: false,
  reset: () => {},
  markDirty: () => {},
  bringToFront: () => 1,
})

export function useStickers() {
  return useContext(StickerResetContext)
}

export function StickerResetProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const [resetKey, setResetKey] = useState(0)
  const [dirty, setDirty] = useState(false)
  const topZ = useRef(50)

  const markDirty = useCallback(() => setDirty(true), [])
  const bringToFront = useCallback(() => {
    topZ.current += 1
    return topZ.current
  }, [])
  const reset = useCallback(() => {
    topZ.current = 50
    setResetKey((key) => key + 1)
    setDirty(false)
  }, [])

  return (
    <StickerResetContext.Provider
      value={{ resetKey, dirty, reset, markDirty, bringToFront }}
    >
      {children}
    </StickerResetContext.Provider>
  )
}

const DRAG_THRESHOLD_PX = 6

export function Draggable({
  children,
  className,
  ariaHidden = false,
  style,
  float,
}: {
  children: React.ReactNode
  className?: string
  ariaHidden?: boolean
  style?: React.CSSProperties
  float?: StickerFloat
}) {
  const { resetKey, markDirty, bringToFront } = useStickers()
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const [dragging, setDragging] = useState(false)
  const [zIndex, setZIndex] = useState<number | undefined>(undefined)
  const dragRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    originX: number
    originY: number
    moved: boolean
  } | null>(null)
  const suppressClick = useRef(false)

  useEffect(() => {
    if (resetKey === 0) return
    setZIndex(undefined)
    const xControls = animate(x, 0, {
      type: "spring",
      stiffness: 320,
      damping: 24,
    })
    const yControls = animate(y, 0, {
      type: "spring",
      stiffness: 320,
      damping: 24,
    })
    return () => {
      xControls.stop()
      yControls.stop()
    }
  }, [resetKey, x, y])

  function handlePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return
    const target = event.target as HTMLElement | null
    if (
      target?.closest(
        "button, a, input, textarea, select, video, [data-no-drag]"
      )
    ) {
      return
    }
    setZIndex(bringToFront())
    suppressClick.current = false
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: x.get(),
      originY: y.get(),
      moved: false,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const active = dragRef.current
    if (!active || active.pointerId !== event.pointerId) return
    const dx = event.clientX - active.startX
    const dy = event.clientY - active.startY
    if (!active.moved) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return
      active.moved = true
      suppressClick.current = true
      setDragging(true)
      markDirty()
    }
    x.set(active.originX + dx)
    y.set(active.originY + dy)
  }

  function finishDrag(event: React.PointerEvent<HTMLDivElement>) {
    const active = dragRef.current
    if (!active || active.pointerId !== event.pointerId) return
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    dragRef.current = null
    setDragging(false)
  }

  function handleClickCapture(event: React.MouseEvent<HTMLDivElement>) {
    if (!suppressClick.current) return
    suppressClick.current = false
    event.preventDefault()
    event.stopPropagation()
  }

  return (
    <motion.div
      aria-hidden={ariaHidden ? true : undefined}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      onClickCapture={handleClickCapture}
      onDragStart={(event) => event.preventDefault()}
      style={{
        x,
        y,
        zIndex: dragging ? Math.max(zIndex ?? 50, 90) : zIndex,
        ...style,
      }}
      animate={{ scale: dragging ? 1.06 : 1 }}
      transition={{ type: "spring", stiffness: 380, damping: 24 }}
      className={`pointer-events-auto touch-none select-none ${
        dragging ? "cursor-grabbing" : "cursor-grab"
      } ${className ?? ""}`}
    >
      {float ? (
        <motion.div
          animate={{
            y: [0, -(float.distance ?? 7), 0],
            rotate: [
              -(float.wiggle ?? 1.4),
              float.wiggle ?? 1.4,
              -(float.wiggle ?? 1.4),
            ],
          }}
          transition={{
            duration: float.duration ?? 6,
            delay: float.delay ?? 0,
            repeat: Infinity,
            ease: "easeInOut",
          }}
        >
          {children}
        </motion.div>
      ) : (
        children
      )}
    </motion.div>
  )
}
