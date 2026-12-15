"use client"

import { motion } from "motion/react"
import { useRef, useState } from "react"

import {
  SPRING_BOUNCY,
  SPRING_SNAPPY,
} from "@/components/marketing/motion-primitives"

export type Offset = { x: number; y: number }

type DraggableArtifactProps = {
  id: string
  position: Offset
  zIndex: number
  restRotate?: number
  entranceDelay?: number
  className?: string
  onMove: (id: string, next: Offset) => void
  onBringToFront: (id: string) => void
  children: React.ReactNode
}

const DRAG_THRESHOLD_PX = 5

export function DraggableArtifact({
  id,
  position,
  zIndex,
  restRotate = 0,
  entranceDelay = 0,
  className = "",
  onMove,
  onBringToFront,
  children,
}: DraggableArtifactProps) {
  const [dragging, setDragging] = useState(false)
  const dragRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    originX: number
    originY: number
    moved: boolean
  } | null>(null)
  const suppressClickRef = useRef(false)

  function handlePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return

    const target = event.target as HTMLElement | null
    if (target?.closest("button[data-no-drag], a, input, textarea")) {
      onBringToFront(id)
      return
    }

    onBringToFront(id)
    suppressClickRef.current = false
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: position.x,
      originY: position.y,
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
      suppressClickRef.current = true
      setDragging(true)
    }

    onMove(id, {
      x: active.originX + dx,
      y: active.originY + dy,
    })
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
    if (!suppressClickRef.current) return
    suppressClickRef.current = false
    event.preventDefault()
    event.stopPropagation()
  }

  return (
    <motion.div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      onClickCapture={handleClickCapture}
      onDragStart={(event) => event.preventDefault()}
      animate={{
        x: position.x,
        y: position.y,
        rotate: dragging ? 0 : restRotate,
        scale: dragging ? 1.045 : 1,
      }}
      whileHover={dragging ? undefined : { scale: 1.035 }}
      transition={
        dragging
          ? {
              x: { duration: 0 },
              y: { duration: 0 },
              scale: SPRING_SNAPPY,
              rotate: SPRING_SNAPPY,
            }
          : SPRING_BOUNCY
      }
      style={{ zIndex }}
      className={`pointer-events-auto touch-none select-none ${
        dragging ? "cursor-grabbing" : "cursor-grab"
      } ${className}`}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.88, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ ...SPRING_BOUNCY, delay: entranceDelay }}
      >
        {children}
      </motion.div>
    </motion.div>
  )
}
