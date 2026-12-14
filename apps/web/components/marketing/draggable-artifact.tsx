"use client"

import { useRef, useState } from "react"

export type Offset = { x: number; y: number }

type DraggableArtifactProps = {
  id: string
  position: Offset
  zIndex: number
  restRotate?: number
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

  const transform = dragging
    ? `translate3d(${position.x}px, ${position.y}px, 0) scale(1.03) rotate(0deg)`
    : `translate3d(${position.x}px, ${position.y}px, 0) rotate(${restRotate}deg)`

  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      onClickCapture={handleClickCapture}
      onDragStart={(event) => event.preventDefault()}
      style={{
        transform,
        zIndex,
        transition: dragging
          ? "none"
          : "transform 280ms cubic-bezier(0.22, 1, 0.36, 1)",
      }}
      className={`pointer-events-auto touch-none select-none ${
        dragging ? "cursor-grabbing" : "cursor-grab"
      } ${className}`}
    >
      {children}
    </div>
  )
}
