"use client"

import { useEffect, useRef, useState } from "react"

type Point = readonly [number, number]

type PencilOptions = {
  seed?: number
  width?: number
  passes?: number
  wobble?: number
  alpha?: number
  color?: string
  closed?: boolean
}

type OverlayMode = "glasses" | "star" | "censor" | "clean"

const OVERLAYS: readonly OverlayMode[] = ["glasses", "star", "censor", "clean"]

const OVERLAY_HINTS: Record<OverlayMode, string> = {
  glasses: "round frames",
  star: "★ online",
  censor: "do not disturb",
  clean: "id photo",
}

const LOGICAL_WIDTH = 240
const LOGICAL_HEIGHT = 290

function mulberry32(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function fillPolygon(
  ctx: CanvasRenderingContext2D,
  points: readonly Point[],
  color: string
) {
  if (points.length < 3) return
  ctx.save()
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(points[0][0], points[0][1])
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i][0], points[i][1])
  }
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

function drawPencilPath(
  ctx: CanvasRenderingContext2D,
  points: readonly Point[],
  options: PencilOptions = {}
) {
  if (points.length < 2) return
  const {
    seed = 1,
    width = 2.1,
    passes = 2,
    wobble = 0.85,
    alpha = 0.92,
    color = "#18202B",
    closed = false,
  } = options

  const rand = mulberry32(seed)
  const source = closed ? [...points, points[0]] : points

  ctx.save()
  ctx.strokeStyle = color
  ctx.lineCap = "round"
  ctx.lineJoin = "round"

  for (let pass = 0; pass < passes; pass++) {
    const passAlpha = pass === 0 ? alpha : alpha * 0.45
    const passWidth = pass === 0 ? width : Math.max(0.9, width * 0.65)
    ctx.globalAlpha = passAlpha
    ctx.lineWidth = passWidth

    ctx.beginPath()
    for (let i = 0; i < source.length - 1; i++) {
      const [x1, y1] = source[i]
      const [x2, y2] = source[i + 1]
      const dist = Math.hypot(x2 - x1, y2 - y1)
      const segments = Math.max(1, Math.ceil(dist / 6))

      for (let s = 0; s <= segments; s++) {
        if (i > 0 && s === 0) continue
        const t = s / segments
        const edgeDamp = s === 0 || s === segments ? 0.25 : 1
        const ox = (rand() - 0.5) * wobble * 2 * edgeDamp
        const oy = (rand() - 0.5) * wobble * 2 * edgeDamp
        const px = x1 + (x2 - x1) * t + ox
        const py = y1 + (y2 - y1) * t + oy
        if (i === 0 && s === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
    }
    ctx.stroke()
  }

  ctx.restore()
}

function drawCyanHatching(
  ctx: CanvasRenderingContext2D,
  neckClip: readonly Point[]
) {
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(neckClip[0][0], neckClip[0][1])
  for (let i = 1; i < neckClip.length; i++) {
    ctx.lineTo(neckClip[i][0], neckClip[i][1])
  }
  ctx.closePath()
  ctx.clip()

  ctx.strokeStyle = "rgba(75, 156, 211, 0.48)"
  ctx.lineWidth = 1.15
  for (let x = 78; x < 168; x += 4.2) {
    ctx.beginPath()
    ctx.moveTo(x, 186)
    ctx.lineTo(x - 18, 224)
    ctx.stroke()
  }
  for (let x = 86; x < 160; x += 5.5) {
    ctx.beginPath()
    ctx.moveTo(x, 190)
    ctx.lineTo(x + 12, 214)
    ctx.stroke()
  }
  ctx.restore()
}

const BACK_HAIR: readonly Point[] = [
  [65, 128],
  [60, 156],
  [54, 178],
  [68, 188],
  [73, 200],
  [85, 194],
  [155, 194],
  [167, 200],
  [172, 188],
  [186, 178],
  [180, 156],
  [175, 128],
  [166, 90],
  [145, 70],
  [120, 65],
  [95, 70],
  [74, 90],
]

const SWEATER_BODY: readonly Point[] = [
  [52, 284],
  [62, 240],
  [80, 224],
  [104, 216],
  [136, 216],
  [160, 224],
  [178, 240],
  [188, 284],
]

const NECK_SHAPE: readonly Point[] = [
  [106, 184],
  [104, 224],
  [136, 224],
  [134, 184],
]

const COLLAR_LEFT: readonly Point[] = [
  [106, 213],
  [86, 221],
  [94, 243],
  [117, 232],
]

const COLLAR_RIGHT: readonly Point[] = [
  [134, 213],
  [154, 221],
  [146, 243],
  [123, 232],
]

const FACE_CONTOUR: readonly Point[] = [
  [76, 118],
  [74, 146],
  [78, 168],
  [93, 185],
  [112, 194],
  [128, 194],
  [147, 185],
  [162, 168],
  [166, 146],
  [164, 118],
  [154, 92],
  [120, 84],
  [86, 92],
]

const FRONT_BANGS: readonly Point[] = [
  [72, 134],
  [70, 108],
  [78, 82],
  [98, 69],
  [120, 66],
  [144, 70],
  [164, 84],
  [170, 110],
  [168, 136],
  [162, 126],
  [159, 142],
  [154, 116],
  [147, 131],
  [143, 106],
  [134, 128],
  [127, 102],
  [121, 126],
  [113, 103],
  [105, 129],
  [98, 105],
  [90, 127],
  [85, 110],
  [78, 136],
]

const LEFT_SIDE_TUFT: readonly Point[] = [
  [76, 132],
  [68, 158],
  [76, 174],
  [83, 156],
]

const RIGHT_SIDE_TUFT: readonly Point[] = [
  [164, 132],
  [172, 158],
  [164, 174],
  [157, 156],
]

const HEADPHONE_BAND: readonly Point[] = [
  [65, 124],
  [66, 96],
  [76, 72],
  [97, 57],
  [120, 53],
  [143, 57],
  [164, 72],
  [174, 96],
  [175, 124],
]

const LEFT_CUP: readonly Point[] = [
  [58, 118],
  [70, 114],
  [74, 146],
  [61, 150],
  [55, 136],
]

const RIGHT_CUP: readonly Point[] = [
  [182, 118],
  [170, 114],
  [166, 146],
  [179, 150],
  [185, 136],
]

function drawEye(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  gazeX: number,
  gazeY: number,
  blinkAmount: number,
  seed: number
) {
  const openHeight = Math.max(1.5, 14.5 * (1 - blinkAmount))

  ctx.save()
  ctx.beginPath()
  ctx.ellipse(cx, cy, 12.5, openHeight, 0, 0, Math.PI * 2)
  ctx.fillStyle = "#FAF8F3"
  ctx.fill()
  ctx.clip()

  if (blinkAmount < 0.8) {
    const px = cx + gazeX * 4.4
    const py = cy + gazeY * 2.8

    // Iris
    ctx.fillStyle = "#5B7490"
    ctx.beginPath()
    ctx.ellipse(px, py, 6.2, 8.6, 0, 0, Math.PI * 2)
    ctx.fill()

    // Upper iris shadow
    ctx.fillStyle = "#2E3F54"
    ctx.beginPath()
    ctx.ellipse(px, py - 2.6, 5.8, 5.2, 0, 0, Math.PI * 2)
    ctx.fill()

    // Crisp pupil dot
    ctx.fillStyle = "#141920"
    ctx.beginPath()
    ctx.ellipse(px, py + 0.6, 2.7, 3.6, 0, 0, Math.PI * 2)
    ctx.fill()

    // Specular anime catchlights
    ctx.fillStyle = "#FFFFFF"
    ctx.beginPath()
    ctx.arc(px - 2.3, py - 3.3, 1.9, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.arc(px + 2.4, py + 2.6, 1, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()

  // Hand-drawn upper lash + subtle lower lid
  if (blinkAmount >= 0.8) {
    drawPencilPath(
      ctx,
      [
        [cx - 13, cy + 2],
        [cx, cy + 4],
        [cx + 13, cy + 2],
      ],
      { seed, width: 2.5, passes: 2, wobble: 0.45, color: "#18202B" }
    )
    return
  }

  const lashLift = openHeight * 0.88
  drawPencilPath(
    ctx,
    [
      [cx - 14, cy - 1],
      [cx - 8, cy - lashLift],
      [cx, cy - lashLift - 1.5],
      [cx + 8, cy - lashLift],
      [cx + 14, cy - 1],
    ],
    { seed, width: 2.6, passes: 2, wobble: 0.55, color: "#18202B" }
  )
  drawPencilPath(
    ctx,
    [
      [cx - 8, cy + openHeight * 0.85],
      [cx, cy + openHeight * 0.96],
      [cx + 8, cy + openHeight * 0.85],
    ],
    {
      seed: seed + 9,
      width: 1.25,
      passes: 1,
      wobble: 0.35,
      alpha: 0.72,
      color: "#18202B",
    }
  )
}

function drawCrimsonOverlay(ctx: CanvasRenderingContext2D, mode: OverlayMode) {
  const red = "#D92B2B"

  if (mode === "glasses") {
    const leftLens: Point[] = []
    const rightLens: Point[] = []
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2
      leftLens.push([95 + Math.cos(a) * 18.5, 145 + Math.sin(a) * 16.5])
      rightLens.push([145 + Math.cos(a) * 18.5, 145 + Math.sin(a) * 16.5])
    }
    drawPencilPath(ctx, leftLens, {
      seed: 701,
      width: 2.2,
      passes: 2,
      wobble: 0.9,
      color: red,
      closed: true,
    })
    drawPencilPath(ctx, rightLens, {
      seed: 702,
      width: 2.2,
      passes: 2,
      wobble: 0.9,
      color: red,
      closed: true,
    })
    // Bridge & temples
    drawPencilPath(
      ctx,
      [
        [113.5, 143],
        [120, 141],
        [126.5, 143],
      ],
      { seed: 703, width: 2.1, passes: 2, wobble: 0.6, color: red }
    )
    drawPencilPath(
      ctx,
      [
        [76.5, 142],
        [67, 139],
      ],
      { seed: 704, width: 2, passes: 2, wobble: 0.5, color: red }
    )
    drawPencilPath(
      ctx,
      [
        [163.5, 142],
        [173, 139],
      ],
      { seed: 705, width: 2, passes: 2, wobble: 0.5, color: red }
    )
    return
  }

  if (mode === "star") {
    const starPts: Point[] = [
      [194, 34],
      [199, 49],
      [215, 49],
      [202, 58],
      [207, 73],
      [194, 64],
      [181, 73],
      [186, 58],
      [173, 49],
      [189, 49],
    ]
    drawPencilPath(ctx, starPts, {
      seed: 710,
      width: 2.3,
      passes: 2,
      wobble: 1.05,
      color: red,
      closed: true,
    })
    drawPencilPath(
      ctx,
      [
        [44, 52],
        [52, 52],
      ],
      { seed: 711, width: 1.8, passes: 1, wobble: 0.4, color: red }
    )
    drawPencilPath(
      ctx,
      [
        [48, 48],
        [48, 56],
      ],
      { seed: 712, width: 1.8, passes: 1, wobble: 0.4, color: red }
    )
    return
  }

  if (mode === "censor") {
    const strokes: readonly (readonly Point[])[] = [
      [
        [64, 139],
        [178, 137],
      ],
      [
        [176, 143],
        [62, 145],
      ],
      [
        [66, 149],
        [177, 147],
      ],
      [
        [174, 153],
        [68, 155],
      ],
    ]
    strokes.forEach((line, idx) => {
      drawPencilPath(ctx, line, {
        seed: 720 + idx,
        width: 2.8,
        passes: 2,
        wobble: 1.15,
        alpha: 0.94,
        color: red,
      })
    })
    return
  }

  // "clean" mode: tiny crimson heart in the lower-right margin
  const heart: readonly Point[] = [
    [194, 248],
    [188, 241],
    [182, 244],
    [183, 253],
    [194, 265],
    [205, 253],
    [206, 244],
    [200, 241],
  ]
  drawPencilPath(ctx, heart, {
    seed: 730,
    width: 2.1,
    passes: 2,
    wobble: 0.75,
    color: red,
    closed: true,
  })
}

export function OperatorIdMascot({
  compact = false,
  variant = "card",
  onOverlayHint,
}: {
  compact?: boolean
  variant?: "card" | "portrait"
  onOverlayHint?: (hint: string) => void
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const overlayRef = useRef<OverlayMode>("glasses")
  const [overlayIndex, setOverlayIndex] = useState(0)

  const activeOverlay = OVERLAYS[overlayIndex]
  overlayRef.current = activeOverlay

  useEffect(() => {
    onOverlayHint?.(OVERLAY_HINTS[activeOverlay])
  }, [activeOverlay, onOverlayHint])

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d")
    if (!canvas || !ctx) return

    let targetGazeX = 0
    let targetGazeY = 0
    let currentGazeX = 0
    let currentGazeY = 0
    let nextBlinkAt = performance.now() + 3400
    let blinkStart = -1
    let rafId = 0

    function setupCanvas() {
      if (!canvas || !ctx) return
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5)
      canvas.width = LOGICAL_WIDTH * dpr
      canvas.height = LOGICAL_HEIGHT * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    function onPointerMove(event: MouseEvent) {
      if (!canvas) return
      const rect = canvas.getBoundingClientRect()
      const cx = rect.left + rect.width * 0.5
      const cy = rect.top + rect.height * 0.5
      const dx = (event.clientX - cx) / Math.max(rect.width * 1.4, 220)
      const dy = (event.clientY - cy) / Math.max(rect.height * 1.4, 220)
      targetGazeX = Math.max(-1, Math.min(1, dx))
      targetGazeY = Math.max(-1, Math.min(1, dy))
    }

    function render(now: number) {
      if (!ctx) return

      currentGazeX += (targetGazeX - currentGazeX) * 0.14
      currentGazeY += (targetGazeY - currentGazeY) * 0.14

      let blinkAmount = 0
      if (blinkStart < 0 && now >= nextBlinkAt) {
        blinkStart = now
      }
      if (blinkStart >= 0) {
        const elapsed = now - blinkStart
        const duration = 170
        if (elapsed >= duration) {
          blinkStart = -1
          nextBlinkAt = now + 3600 + ((now * 17) % 1900)
        } else {
          blinkAmount = Math.sin((elapsed / duration) * Math.PI)
        }
      }

      ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT)

      // Paper margin + sky-blue ID backdrop
      ctx.fillStyle = "#FAF8F3"
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT)

      ctx.fillStyle = "#4B9CD3"
      ctx.fillRect(7, 7, LOGICAL_WIDTH - 14, LOGICAL_HEIGHT - 14)

      // Subtle paper grain dots over backdrop
      const grainRand = mulberry32(99)
      ctx.fillStyle = "rgba(255, 255, 255, 0.08)"
      for (let i = 0; i < 90; i++) {
        const gx = 10 + grainRand() * (LOGICAL_WIDTH - 20)
        const gy = 10 + grainRand() * (LOGICAL_HEIGHT - 20)
        ctx.fillRect(gx, gy, 1.5, 1.5)
      }

      // Clip character silhouette inside ID frame
      ctx.save()
      ctx.beginPath()
      ctx.rect(7, 7, LOGICAL_WIDTH - 14, LOGICAL_HEIGHT - 14)
      ctx.clip()

      // Back hair
      fillPolygon(ctx, BACK_HAIR, "#536578")
      drawPencilPath(ctx, BACK_HAIR, {
        seed: 10,
        width: 2.1,
        passes: 2,
        wobble: 0.75,
        closed: true,
      })

      // Sweater & neck
      fillPolygon(ctx, SWEATER_BODY, "#2A3442")
      drawPencilPath(ctx, SWEATER_BODY, {
        seed: 20,
        width: 2.1,
        passes: 2,
        wobble: 0.7,
        closed: true,
      })

      fillPolygon(ctx, NECK_SHAPE, "#F6F3EC")
      drawCyanHatching(ctx, NECK_SHAPE)
      drawPencilPath(ctx, NECK_SHAPE, {
        seed: 30,
        width: 1.9,
        passes: 2,
        wobble: 0.55,
      })

      // White shirt collar
      fillPolygon(ctx, COLLAR_LEFT, "#FFFFFF")
      fillPolygon(ctx, COLLAR_RIGHT, "#FFFFFF")
      drawPencilPath(ctx, COLLAR_LEFT, {
        seed: 40,
        width: 1.9,
        passes: 2,
        wobble: 0.55,
        closed: true,
      })
      drawPencilPath(ctx, COLLAR_RIGHT, {
        seed: 41,
        width: 1.9,
        passes: 2,
        wobble: 0.55,
        closed: true,
      })

      // Sweater fold ticks
      drawPencilPath(
        ctx,
        [
          [75, 260],
          [81, 276],
        ],
        { seed: 45, width: 1.3, passes: 1, wobble: 0.4, color: "#68788D" }
      )
      drawPencilPath(
        ctx,
        [
          [165, 260],
          [159, 276],
        ],
        { seed: 46, width: 1.3, passes: 1, wobble: 0.4, color: "#68788D" }
      )

      // Face base
      fillPolygon(ctx, FACE_CONTOUR, "#F6F3EC")
      drawPencilPath(ctx, FACE_CONTOUR, {
        seed: 50,
        width: 2.1,
        passes: 2,
        wobble: 0.65,
        closed: true,
      })

      // Subtle blush / cheek ticks
      drawPencilPath(
        ctx,
        [
          [85, 162],
          [89, 159],
        ],
        { seed: 55, width: 1.2, passes: 1, wobble: 0.25, color: "#8DB9DB" }
      )
      drawPencilPath(
        ctx,
        [
          [151, 162],
          [155, 159],
        ],
        { seed: 56, width: 1.2, passes: 1, wobble: 0.25, color: "#8DB9DB" }
      )

      // Eyes
      drawEye(ctx, 95, 145, currentGazeX, currentGazeY, blinkAmount, 100)
      drawEye(ctx, 145, 145, currentGazeX, currentGazeY, blinkAmount, 200)

      // Eyebrows
      drawPencilPath(
        ctx,
        [
          [84, 125],
          [96, 123],
          [106, 125],
        ],
        { seed: 210, width: 1.6, passes: 1, wobble: 0.4 }
      )
      drawPencilPath(
        ctx,
        [
          [134, 125],
          [144, 123],
          [156, 125],
        ],
        { seed: 211, width: 1.6, passes: 1, wobble: 0.4 }
      )

      // Minimal dot nose + tiny calm "o" mouth
      ctx.fillStyle = "#5B8DB8"
      ctx.beginPath()
      ctx.arc(120, 158, 1.35, 0, Math.PI * 2)
      ctx.fill()

      ctx.fillStyle = "#F09B8C"
      ctx.beginPath()
      ctx.ellipse(120, 174, 2.3, 3, 0, 0, Math.PI * 2)
      ctx.fill()
      drawPencilPath(
        ctx,
        [
          [118, 173],
          [120, 171],
          [122, 173],
          [120, 177],
        ],
        { seed: 220, width: 1.2, passes: 1, wobble: 0.2, closed: true }
      )

      // Side hair tufts + choppy bangs
      fillPolygon(ctx, LEFT_SIDE_TUFT, "#6A7D92")
      fillPolygon(ctx, RIGHT_SIDE_TUFT, "#6A7D92")
      drawPencilPath(ctx, LEFT_SIDE_TUFT, {
        seed: 230,
        width: 1.9,
        passes: 2,
        wobble: 0.65,
        closed: true,
      })
      drawPencilPath(ctx, RIGHT_SIDE_TUFT, {
        seed: 231,
        width: 1.9,
        passes: 2,
        wobble: 0.65,
        closed: true,
      })

      fillPolygon(ctx, FRONT_BANGS, "#6A7D92")
      drawPencilPath(ctx, FRONT_BANGS, {
        seed: 240,
        width: 2.1,
        passes: 2,
        wobble: 0.7,
        closed: true,
      })

      // Hair highlight ticks + pin
      drawPencilPath(
        ctx,
        [
          [82, 102],
          [92, 99],
        ],
        { seed: 250, width: 1.5, passes: 1, wobble: 0.3, color: "#FAF8F3" }
      )
      drawPencilPath(
        ctx,
        [
          [83, 107],
          [91, 105],
        ],
        { seed: 251, width: 1.4, passes: 1, wobble: 0.3, color: "#FAF8F3" }
      )

      // Minimal studio headphones
      drawPencilPath(ctx, HEADPHONE_BAND, {
        seed: 260,
        width: 5.2,
        passes: 1,
        wobble: 0.45,
        color: "#2B6CE6",
      })
      drawPencilPath(ctx, HEADPHONE_BAND, {
        seed: 261,
        width: 2.1,
        passes: 2,
        wobble: 0.55,
        color: "#18202B",
      })

      fillPolygon(ctx, LEFT_CUP, "#2B6CE6")
      fillPolygon(ctx, RIGHT_CUP, "#2B6CE6")
      drawPencilPath(ctx, LEFT_CUP, {
        seed: 265,
        width: 2,
        passes: 2,
        wobble: 0.5,
        closed: true,
      })
      drawPencilPath(ctx, RIGHT_CUP, {
        seed: 266,
        width: 2,
        passes: 2,
        wobble: 0.5,
        closed: true,
      })

      // Interactive crimson marker layer
      drawCrimsonOverlay(ctx, overlayRef.current)

      ctx.restore()

      // Crisp inner hairline around ID photo
      ctx.strokeStyle = "rgba(24, 32, 43, 0.18)"
      ctx.lineWidth = 1
      ctx.strokeRect(7.5, 7.5, LOGICAL_WIDTH - 15, LOGICAL_HEIGHT - 15)

      rafId = requestAnimationFrame(render)
    }

    setupCanvas()
    rafId = requestAnimationFrame(render)
    window.addEventListener("mousemove", onPointerMove)
    window.addEventListener("resize", setupCanvas)

    return () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener("mousemove", onPointerMove)
      window.removeEventListener("resize", setupCanvas)
    }
  }, [])

  function cycleOverlay() {
    setOverlayIndex((current) => (current + 1) % OVERLAYS.length)
  }

  const canvasButton = (
    <button
      type="button"
      onClick={cycleOverlay}
      title="Click to cycle red-marker doodle"
      aria-label="Click to cycle red-marker doodle overlay"
      className="relative block w-full cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-[var(--accent-cobalt)]"
    >
      <canvas
        ref={canvasRef}
        width={LOGICAL_WIDTH}
        height={LOGICAL_HEIGHT}
        className="block h-auto w-full rounded-[6px]"
      />
    </button>
  )

  if (variant === "portrait") {
    return <div className="w-full select-none">{canvasButton}</div>
  }

  return (
    <div
      className={`group relative inline-flex items-start gap-2 select-none ${compact ? "max-w-[168px]" : "max-w-[214px]"}`}
    >
      <div className="os-window overflow-hidden transition-transform duration-200 group-hover:-translate-y-0.5">
        <div className="os-titlebar flex items-center justify-between px-2.5 py-1.5">
          <div className="flex items-center gap-1">
            <span className="size-2 rounded-full bg-[#ff5f57]" />
            <span className="size-2 rounded-full bg-[#febc2e]" />
            <span className="size-2 rounded-full bg-[#28c840]" />
          </div>
          <span className="font-mono text-[10px] text-[var(--fg-muted)]">
            operator_id.png
          </span>
        </div>

        <div className="p-1.5">{canvasButton}</div>

        <div className="flex items-center justify-between border-t border-[var(--border-subtle)] px-2.5 py-1 font-mono text-[10px] text-[var(--fg-muted)]">
          <span>4.0 × 3.0cm</span>
          <span className="text-[var(--accent-crimson)]">
            {OVERLAY_HINTS[activeOverlay]}
          </span>
        </div>
      </div>

      {!compact ? (
        <div
          aria-hidden="true"
          className="font-note pt-3 text-xs leading-none tracking-wide text-[var(--accent-pen)] [writing-mode:vertical-rl]"
        >
          証明写真 // kompyutah-01
        </div>
      ) : null}
    </div>
  )
}

export { OperatorIdMascot as CharcoalMascot }
