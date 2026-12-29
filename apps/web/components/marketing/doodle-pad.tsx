"use client"

import { Eraser } from "lucide-react"
import { useEffect, useRef, useState } from "react"

const PEN_COLORS = [
  { id: "sumi", label: "sumi ink", light: "#18202b", dark: "#f2f1ec" },
  { id: "crimson", label: "crimson marker", light: "#d92b2b", dark: "#f25c5c" },
  { id: "pen", label: "ballpoint blue", light: "#2442d8", dark: "#7ba4ff" },
] as const

type PenId = (typeof PEN_COLORS)[number]["id"]

export function DoodlePad({ inkMode = false }: { inkMode?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)
  const hasDrawn = useRef(false)
  const last = useRef({ x: 0, y: 0 })
  const [pen, setPen] = useState<PenId>("sumi")
  const [empty, setEmpty] = useState(true)
  const penRef = useRef<PenId>(pen)
  penRef.current = pen

  function activeColor() {
    const swatch =
      PEN_COLORS.find((item) => item.id === penRef.current) ?? PEN_COLORS[0]
    return inkMode ? swatch.dark : swatch.light
  }

  function clearCanvas() {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d")
    if (!canvas || !ctx) return
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    hasDrawn.current = false
    setEmpty(true)
  }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    function setupSize() {
      if (!canvas) return
      const rect = canvas.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const ctx = canvas.getContext("2d")
      canvas.width = Math.max(1, Math.floor(rect.width * dpr))
      canvas.height = Math.max(1, Math.floor(rect.height * dpr))
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0)
      hasDrawn.current = false
      setEmpty(true)
    }

    setupSize()
    window.addEventListener("resize", setupSize)
    return () => window.removeEventListener("resize", setupSize)
  }, [])

  function getPoint(event: React.PointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    return { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }

  function handlePointerDown(event: React.PointerEvent<HTMLCanvasElement>) {
    event.currentTarget.setPointerCapture(event.pointerId)
    drawing.current = true
    last.current = getPoint(event)
    if (!hasDrawn.current) {
      hasDrawn.current = true
      setEmpty(false)
    }
  }

  function handlePointerMove(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return
    const ctx = canvasRef.current?.getContext("2d")
    if (!ctx) return

    const next = getPoint(event)
    ctx.strokeStyle = activeColor()
    ctx.lineCap = "round"
    ctx.lineJoin = "round"

    ctx.globalAlpha = 0.92
    ctx.lineWidth = penRef.current === "crimson" ? 2.8 : 2.1
    ctx.beginPath()
    ctx.moveTo(last.current.x, last.current.y)
    ctx.lineTo(next.x, next.y)
    ctx.stroke()

    ctx.globalAlpha = 0.35
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(
      last.current.x + (Math.random() - 0.5) * 1.6,
      last.current.y + (Math.random() - 0.5) * 1.6
    )
    ctx.lineTo(
      next.x + (Math.random() - 0.5) * 1.6,
      next.y + (Math.random() - 0.5) * 1.6
    )
    ctx.stroke()
    ctx.globalAlpha = 1

    last.current = next
  }

  function handlePointerUp() {
    drawing.current = false
  }

  return (
    <div className="w-full max-w-[260px] overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 shadow-[0_2px_8px_#0000000D] backdrop-blur-sm">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-chrome)] px-2.5 py-1.5">
        <div className="flex items-center gap-1.5">
          <span className="block size-2 rounded-full bg-[#ff5f57]" />
          <span className="block size-2 rounded-full bg-[#febc2e]" />
          <span className="block size-2 rounded-full bg-[#28c840]" />
          <span className="ml-1 font-mono text-[9px] text-[var(--fg-muted)]">
            margin doodle
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <div
            className="flex items-center gap-1"
            role="group"
            aria-label="Pen color"
          >
            {PEN_COLORS.map((item) => {
              const selected = pen === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  title={item.label}
                  aria-label={item.label}
                  aria-pressed={selected}
                  onClick={() => setPen(item.id)}
                  className={`block size-3 rounded-full border transition-transform ${
                    selected
                      ? "scale-110 border-[var(--fg-ink)] ring-2 ring-[var(--accent-cobalt)]/40"
                      : "border-[var(--border-strong)] opacity-70 hover:opacity-100"
                  }`}
                  style={{ backgroundColor: inkMode ? item.dark : item.light }}
                />
              )
            })}
          </div>
          <button
            type="button"
            onClick={clearCanvas}
            className="inline-flex items-center gap-1 rounded px-1 py-0.5 font-mono text-[9px] text-[var(--fg-muted)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--fg-ink)]"
          >
            <Eraser className="size-2.5" aria-hidden />
            clear
          </button>
        </div>
      </div>

      <div className="relative bg-[var(--bg-surface)]/60">
        {empty ? (
          <span
            aria-hidden
            className="pointer-events-none absolute top-2 left-3 font-hand text-lg text-[var(--fg-muted)] select-none"
          >
            ~ doodle here ~
          </span>
        ) : null}
        <canvas
          ref={canvasRef}
          className="block h-[86px] w-full cursor-crosshair touch-none"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        />
        <span className="pointer-events-none absolute right-2.5 bottom-1.5 font-mono text-[8px] text-[var(--fg-muted)] opacity-70">
          ink mode · margin doodle · clear
        </span>
      </div>
    </div>
  )
}
