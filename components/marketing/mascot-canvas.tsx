"use client"

import { useEffect, useRef } from "react"

const years = Array.from({ length: 7 }, (_, index) => {
  const year = 2020 + index
  const progress = index / 6
  return {
    year,
    fontSize: (10 + progress * 8.5).toFixed(1),
    tilt: ((index % 2 === 0 ? -1 : 1) * (0.4 + (index % 3) * 0.25)).toFixed(2),
    strike: (1.2 + progress * 0.9).toFixed(1),
  }
})

function inkColors(node: HTMLElement) {
  const ink =
    node.closest("[data-marketing]")?.getAttribute("data-ink") === "ink"
  return {
    colorRGB: ink ? "245, 245, 245" : "14, 14, 14",
    bgHex: ink ? "#111111" : "#ffffff",
  }
}

export function CharcoalMascot() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const charCanvas = canvasRef.current
    const charCtx = charCanvas?.getContext("2d")
    if (!charCanvas || !charCtx) return
    let colors = inkColors(charCanvas)
    let targetEyeX = 0
    let targetEyeY = 0
    let currentEyeX = 0
    let currentEyeY = 0
    let frame = 0

    function mulberry32(seed) {
      return function () {
        let t = (seed += 0x6d2b79f5)
        t = Math.imul(t ^ (t >>> 15), t | 1)
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
      }
    }

    // Subdivide polyline smoothly with organic hand-drawn charcoal wobble
    function subdividePath(points, stepDist, rand, wobble = 0.85) {
      const result = []
      for (let i = 0; i < points.length - 1; i++) {
        const [x1, y1] = points[i]
        const [x2, y2] = points[i + 1]
        const dx = x2 - x1
        const dy = y2 - y1
        const dist = Math.hypot(dx, dy)
        const steps = Math.max(1, Math.ceil(dist / stepDist))
        for (let s = 0; s < steps; s++) {
          const t = s / steps
          const midFactor = Math.sin(t * Math.PI)
          const wx = (rand() - 0.5) * wobble * midFactor
          const wy = (rand() - 0.5) * wobble * midFactor
          result.push([x1 + dx * t + wx, y1 + dy * t + wy])
        }
      }
      result.push(points[points.length - 1])
      return result
    }

    // Procedural Dry Charcoal / Crayon Stipple & Multi-Pass Scratchy Brush
    function drawCharcoalStroke(ctx, points, options = {}) {
      const {
        seed = 1,
        width = 3.4,
        passes = 4,
        jitter = 1.8,
        density = 1.5,
        alpha = 0.78,
        grain = 0.84,
        colorRGB = "15, 15, 15",
      } = options

      const rand = mulberry32(seed)

      for (let p = 0; p < passes; p++) {
        const passOffsetX = (rand() - 0.5) * jitter * 1.25
        const passOffsetY = (rand() - 0.5) * jitter * 1.25
        const densePts = subdividePath(points, 1.25, rand, jitter * 0.6)

        for (let i = 0; i < densePts.length; i++) {
          const [bx, by] = densePts[i]
          const progress = i / Math.max(1, densePts.length - 1)
          const pressure = 0.62 + 0.38 * Math.sin(progress * Math.PI)
          const stamps = Math.max(1, Math.round(density * (1 + rand())))

          for (let s = 0; s < stamps; s++) {
            if (rand() > grain) continue

            const spread = width * 0.5 * pressure
            const sx = bx + passOffsetX + (rand() - 0.5) * spread * 2
            const sy = by + passOffsetY + (rand() - 0.5) * spread * 2
            const dotSize = (0.8 + rand() * 1.65) * (width / 3.0) * pressure
            const dotAlpha = alpha * (0.34 + rand() * 0.66) * pressure

            ctx.fillStyle = `rgba(${colorRGB}, ${dotAlpha.toFixed(3)})`
            ctx.fillRect(sx, sy, dotSize, dotSize * (0.65 + rand() * 0.75))
          }
        }
      }
    }

    // Draw sketchy filled charcoal iris + dark top-heavy shading + subtle white catchlight
    function drawCharcoalIris(ctx, cx, cy, rx, ry, seed, colorRGB, bgHex) {
      const rand = mulberry32(seed)

      // Outer sketchy iris ring (multiple rough charcoal passes)
      const ringPts = []
      const segs = 32
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2
        ringPts.push([
          cx + Math.cos(a) * rx + (rand() - 0.5) * 1.2,
          cy + Math.sin(a) * ry + (rand() - 0.5) * 1.2,
        ])
      }
      drawCharcoalStroke(ctx, ringPts, {
        seed: seed + 10,
        width: 3.3,
        passes: 4,
        jitter: 1.4,
        density: 1.6,
        alpha: 0.88,
        colorRGB,
      })

      // Soft charcoal vertical/horizontal hatching inside iris (darker near top lid)
      for (let row = -ry * 0.82; row <= ry * 0.72; row += 2.0) {
        const halfSpan =
          Math.sqrt(Math.max(0, 1 - (row / ry) ** 2)) * (rx - 1.4)
        if (halfSpan > 2) {
          drawCharcoalStroke(
            ctx,
            [
              [cx - halfSpan, cy + row],
              [cx + halfSpan, cy + row + (rand() - 0.5) * 1.1],
            ],
            {
              seed: seed + Math.round(row * 19),
              width: 2.1,
              passes: 2,
              jitter: 1.2,
              density: 1.15,
              alpha: row < -2 ? 0.52 : 0.22,
              grain: 0.78,
              colorRGB,
            }
          )
        }
      }

      // Dark rough charcoal pupil tucked slightly upward under heavy eyelid
      const pupilCy = cy - 2.2
      const pupilPts = []
      for (let r = 1.4; r <= 7.8; r += 1.7) {
        for (let i = 0; i <= 20; i++) {
          const a = (i / 20) * Math.PI * 2
          pupilPts.push([
            cx + Math.cos(a) * r,
            pupilCy + Math.sin(a) * (r * 1.05),
          ])
        }
      }
      drawCharcoalStroke(ctx, pupilPts, {
        seed: seed + 99,
        width: 3.1,
        passes: 3,
        jitter: 1.2,
        density: 1.85,
        alpha: 0.94,
        colorRGB,
      })

      // Subtle paper catchlight speck on upper-left of iris
      ctx.fillStyle = bgHex
      ctx.beginPath()
      ctx.arc(cx - rx * 0.36, cy - ry * 0.14, 2.4, 0, Math.PI * 2)
      ctx.fill()
    }

    function renderCharacterCanvas() {
      if (!charCanvas || !charCtx) return
      const { colorRGB, bgHex } = colors

      charCtx.clearRect(0, 0, 440, 350)

      // =========================================================================
      // LAYER 1: BACK & SIDE ASYMMETRIC MESSY CHARCOAL HAIR (Exact inspo_3.jpg)
      // Top hair tips start at y=2..8 so they touch the bottom of "2027 will be my year fr"
      // =========================================================================

      const leftHairContours = [
        // Signature far-left jagged stray tuft sticking out horizontally/diagonally
        [
          [110, 4],
          [84, 34],
          [54, 72],
          [78, 58],
          [46, 108],
          [72, 92],
          [44, 148],
        ],
        // Second left outer messy lock
        [
          [132, 2],
          [104, 48],
          [80, 96],
          [64, 148],
          [84, 132],
          [62, 196],
          [52, 264],
          [42, 326],
          [36, 348],
        ],
        // Mid-left thick jagged hair clump
        [
          [146, 2],
          [118, 62],
          [96, 126],
          [78, 194],
          [66, 262],
          [58, 324],
          [52, 348],
        ],
        // Inner-left hair framing wide cheek
        [
          [154, 14],
          [130, 82],
          [112, 148],
          [98, 214],
          [88, 280],
          [80, 332],
          [76, 348],
        ],
        [
          [140, 112],
          [122, 178],
          [110, 246],
          [102, 308],
          [98, 346],
        ],
        // Stray jagged tips on left side
        [
          [74, 218],
          [58, 244],
          [78, 232],
        ],
        [
          [92, 284],
          [76, 316],
          [96, 300],
        ],
      ]

      leftHairContours.forEach((pts, idx) => {
        drawCharcoalStroke(charCtx, pts, {
          seed: 100 + idx * 19,
          width: 4.3,
          passes: 4,
          jitter: 2.1,
          density: 1.55,
          alpha: 0.86,
          colorRGB,
        })
      })

      // Heavy rough charcoal scribbles inside Left Hair Clumps with white paper gaps
      const leftHairScribbles = [
        [
          [124, 16],
          [90, 88],
          [116, 56],
          [78, 128],
          [108, 96],
          [70, 176],
          [102, 142],
          [64, 228],
          [96, 188],
          [56, 284],
          [90, 246],
          [50, 336],
        ],
        [
          [136, 36],
          [110, 110],
          [128, 84],
          [100, 166],
          [120, 136],
          [92, 224],
          [112, 194],
          [84, 286],
          [104, 256],
          [80, 340],
        ],
        [
          [88, 118],
          [66, 168],
          [84, 154],
          [60, 214],
          [78, 198],
          [54, 268],
          [72, 252],
          [46, 326],
        ],
      ]

      leftHairScribbles.forEach((pts, idx) => {
        drawCharcoalStroke(charCtx, pts, {
          seed: 200 + idx * 31,
          width: 3.6,
          passes: 3,
          jitter: 2.5,
          density: 1.4,
          alpha: 0.75,
          grain: 0.78,
          colorRGB,
        })
      })

      // Right outer wild jagged hair silhouette
      const rightHairContours = [
        [
          [334, 6],
          [358, 52],
          [378, 108],
          [364, 98],
          [390, 162],
          [374, 152],
          [398, 224],
          [408, 294],
          [414, 348],
        ],
        [
          [314, 2],
          [338, 56],
          [358, 122],
          [372, 192],
          [384, 264],
          [392, 328],
          [396, 348],
        ],
        [
          [298, 8],
          [320, 72],
          [338, 142],
          [352, 212],
          [362, 280],
          [370, 336],
          [372, 348],
        ],
        [
          [290, 38],
          [308, 108],
          [322, 178],
          [332, 246],
          [340, 310],
          [344, 346],
        ],
        // Stray inward curl near right cheek/jaw
        [
          [320, 206],
          [312, 242],
          [296, 266],
          [310, 256],
        ],
        // Jagged outer tips
        [
          [376, 188],
          [392, 216],
          [372, 206],
        ],
        [
          [356, 264],
          [372, 298],
          [352, 284],
        ],
      ]

      rightHairContours.forEach((pts, idx) => {
        drawCharcoalStroke(charCtx, pts, {
          seed: 300 + idx * 23,
          width: 4.3,
          passes: 4,
          jitter: 2.1,
          density: 1.55,
          alpha: 0.86,
          colorRGB,
        })
      })

      // Heavy rough charcoal scribbles inside Right Hair Clumps
      const rightHairScribbles = [
        [
          [320, 18],
          [348, 92],
          [328, 66],
          [360, 142],
          [338, 112],
          [370, 196],
          [346, 166],
          [378, 256],
          [354, 226],
          [386, 326],
        ],
        [
          [304, 46],
          [326, 122],
          [312, 98],
          [336, 180],
          [320, 158],
          [346, 244],
          [328, 222],
          [354, 314],
        ],
        [
          [350, 126],
          [370, 184],
          [356, 170],
          [380, 238],
          [364, 226],
          [388, 306],
        ],
      ]

      rightHairScribbles.forEach((pts, idx) => {
        drawCharcoalStroke(charCtx, pts, {
          seed: 400 + idx * 29,
          width: 3.6,
          passes: 3,
          jitter: 2.5,
          density: 1.4,
          alpha: 0.75,
          grain: 0.78,
          colorRGB,
        })
      })

      // =========================================================================
      // LAYER 2: SHORT NECK, COLLARBONES & PLAIN SHOULDERS (Exact inspo_3.jpg)
      // =========================================================================

      // Paper mask behind neck & plain shoulders
      charCtx.fillStyle = bgHex
      charCtx.beginPath()
      charCtx.moveTo(192, 246)
      charCtx.lineTo(190, 294)
      charCtx.lineTo(106, 332)
      charCtx.lineTo(96, 350)
      charCtx.lineTo(344, 350)
      charCtx.lineTo(334, 332)
      charCtx.lineTo(250, 294)
      charCtx.lineTo(248, 246)
      charCtx.closePath()
      charCtx.fill()

      // Short rough vertical neck lines
      drawCharcoalStroke(
        charCtx,
        [
          [194, 250],
          [193, 276],
          [191, 294],
        ],
        {
          seed: 501,
          width: 4.1,
          passes: 4,
          jitter: 1.7,
          density: 1.55,
          alpha: 0.88,
          colorRGB,
        }
      )
      drawCharcoalStroke(
        charCtx,
        [
          [246, 250],
          [247, 276],
          [249, 294],
        ],
        {
          seed: 502,
          width: 4.1,
          passes: 4,
          jitter: 1.7,
          density: 1.55,
          alpha: 0.88,
          colorRGB,
        }
      )

      // Plain shoulder lines sloping down from neck
      drawCharcoalStroke(
        charCtx,
        [
          [191, 294],
          [164, 302],
          [132, 316],
          [108, 334],
          [98, 348],
        ],
        {
          seed: 503,
          width: 3.9,
          passes: 4,
          jitter: 1.8,
          density: 1.45,
          alpha: 0.86,
          colorRGB,
        }
      )
      drawCharcoalStroke(
        charCtx,
        [
          [249, 294],
          [276, 302],
          [308, 316],
          [332, 334],
          [342, 348],
        ],
        {
          seed: 504,
          width: 3.9,
          passes: 4,
          jitter: 1.8,
          density: 1.45,
          alpha: 0.86,
          colorRGB,
        }
      )

      // Minimalist collarbone lines & faint plain top neckline (matching bottom of inspo_3.jpg)
      drawCharcoalStroke(
        charCtx,
        [
          [172, 308],
          [196, 314],
          [212, 312],
        ],
        {
          seed: 505,
          width: 3.1,
          passes: 3,
          jitter: 1.5,
          density: 1.3,
          alpha: 0.8,
          colorRGB,
        }
      )
      drawCharcoalStroke(
        charCtx,
        [
          [268, 308],
          [244, 314],
          [230, 312],
        ],
        {
          seed: 506,
          width: 3.1,
          passes: 3,
          jitter: 1.5,
          density: 1.3,
          alpha: 0.8,
          colorRGB,
        }
      )
      drawCharcoalStroke(
        charCtx,
        [
          [168, 318],
          [194, 336],
          [220, 342],
          [246, 336],
          [272, 318],
        ],
        {
          seed: 507,
          width: 3.2,
          passes: 3,
          jitter: 1.7,
          density: 1.3,
          alpha: 0.76,
          colorRGB,
        }
      )
      // Subtle under-chin charcoal shadow scribbles on neck
      drawCharcoalStroke(
        charCtx,
        [
          [196, 256],
          [216, 264],
          [200, 270],
          [224, 276],
        ],
        {
          seed: 508,
          width: 2.5,
          passes: 2,
          jitter: 1.5,
          density: 1.1,
          alpha: 0.56,
          colorRGB,
        }
      )

      // =========================================================================
      // LAYER 3: WIDE ROUND-CHEEKED FACE & SHORT BLUNT CHIN (Exact inspo_3.jpg)
      // =========================================================================

      charCtx.fillStyle = bgHex
      charCtx.beginPath()
      charCtx.moveTo(128, 102)
      charCtx.bezierCurveTo(122, 168, 130, 206, 160, 228)
      charCtx.bezierCurveTo(182, 243, 204, 252, 221, 256)
      charCtx.bezierCurveTo(238, 252, 260, 243, 282, 228)
      charCtx.bezierCurveTo(312, 206, 320, 168, 314, 102)
      charCtx.closePath()
      charCtx.fill()

      // Main rough double-sketched jawline (wide chubby cheeks, blunt short chin—NOT long V-shape!)
      const jawContourMain = [
        [128, 118],
        [126, 158],
        [133, 194],
        [154, 222],
        [185, 241],
        [221, 256],
        [257, 241],
        [288, 222],
        [309, 194],
        [316, 158],
        [314, 118],
      ]
      drawCharcoalStroke(charCtx, jawContourMain, {
        seed: 601,
        width: 4.5,
        passes: 5,
        jitter: 1.9,
        density: 1.65,
        alpha: 0.92,
        colorRGB,
      })

      // Secondary sketchy pencil re-trace along cheeks & chin
      const jawContourSketch = [
        [131, 144],
        [138, 188],
        [162, 219],
        [194, 239],
        [222, 253],
        [254, 238],
        [284, 216],
        [305, 182],
      ]
      drawCharcoalStroke(charCtx, jawContourSketch, {
        seed: 602,
        width: 2.6,
        passes: 2,
        jitter: 1.9,
        density: 1.25,
        alpha: 0.65,
        colorRGB,
      })

      // =========================================================================
      // LAYER 4: WIDE-SET LARGE HALF-LIDDED DEADPAN EYES (Cursor Tracking)
      // =========================================================================

      // Left Eye
      const leftEyeCenterX = 169
      const leftEyeCenterY = 154
      const leftIrisX = leftEyeCenterX + currentEyeX
      const leftIrisY = leftEyeCenterY + currentEyeY

      drawCharcoalIris(
        charCtx,
        leftIrisX,
        leftIrisY,
        19.5,
        19.5,
        701,
        colorRGB,
        bgHex
      )

      // Left eye thin curved lower & outer lid outline
      drawCharcoalStroke(
        charCtx,
        [
          [139, 143],
          [141, 163],
          [152, 177],
          [170, 181],
          [188, 176],
          [198, 161],
          [199, 143],
        ],
        {
          seed: 710,
          width: 3.1,
          passes: 4,
          jitter: 1.4,
          density: 1.45,
          alpha: 0.86,
          colorRGB,
        }
      )

      // Faint lower lid crease
      drawCharcoalStroke(
        charCtx,
        [
          [151, 186],
          [170, 189],
          [187, 185],
        ],
        {
          seed: 711,
          width: 2.0,
          passes: 2,
          jitter: 1.2,
          density: 1.1,
          alpha: 0.54,
          colorRGB,
        }
      )

      // Mask upper part of Left Iris so flat upper lid cuts straight across top of iris
      charCtx.fillStyle = bgHex
      charCtx.beginPath()
      charCtx.moveTo(130, 114)
      charCtx.lineTo(205, 114)
      charCtx.lineTo(205, 144)
      charCtx.quadraticCurveTo(169, 140, 130, 144)
      charCtx.closePath()
      charCtx.fill()

      // Thick, slightly droopy horizontal Upper Eyelid (Left Eye)
      drawCharcoalStroke(
        charCtx,
        [
          [132, 144],
          [156, 142],
          [184, 142],
          [203, 145],
        ],
        {
          seed: 712,
          width: 5.0,
          passes: 5,
          jitter: 1.5,
          density: 1.75,
          alpha: 0.95,
          colorRGB,
        }
      )
      // Thin upper eyelid fold crease above the lash line
      drawCharcoalStroke(
        charCtx,
        [
          [139, 138],
          [171, 136],
          [197, 139],
        ],
        {
          seed: 713,
          width: 2.2,
          passes: 2,
          jitter: 1.3,
          density: 1.2,
          alpha: 0.68,
          colorRGB,
        }
      )

      // Right Eye
      const rightEyeCenterX = 271
      const rightEyeCenterY = 154
      const rightIrisX = rightEyeCenterX + currentEyeX
      const rightIrisY = rightEyeCenterY + currentEyeY

      drawCharcoalIris(
        charCtx,
        rightIrisX,
        rightIrisY,
        19.5,
        19.5,
        751,
        colorRGB,
        bgHex
      )

      // Right eye thin curved lower & outer lid outline
      drawCharcoalStroke(
        charCtx,
        [
          [241, 143],
          [242, 161],
          [252, 176],
          [270, 181],
          [288, 177],
          [299, 163],
          [301, 143],
        ],
        {
          seed: 760,
          width: 3.1,
          passes: 4,
          jitter: 1.4,
          density: 1.45,
          alpha: 0.86,
          colorRGB,
        }
      )

      // Faint lower lid crease
      drawCharcoalStroke(
        charCtx,
        [
          [253, 185],
          [271, 189],
          [289, 186],
        ],
        {
          seed: 761,
          width: 2.0,
          passes: 2,
          jitter: 1.2,
          density: 1.1,
          alpha: 0.54,
          colorRGB,
        }
      )

      // Mask upper part of Right Iris so flat upper lid cuts straight across top of iris
      charCtx.fillStyle = bgHex
      charCtx.beginPath()
      charCtx.moveTo(235, 114)
      charCtx.lineTo(310, 114)
      charCtx.lineTo(310, 144)
      charCtx.quadraticCurveTo(271, 140, 235, 144)
      charCtx.closePath()
      charCtx.fill()

      // Thick, slightly droopy horizontal Upper Eyelid (Right Eye)
      drawCharcoalStroke(
        charCtx,
        [
          [237, 145],
          [258, 142],
          [286, 142],
          [308, 144],
        ],
        {
          seed: 762,
          width: 5.0,
          passes: 5,
          jitter: 1.5,
          density: 1.75,
          alpha: 0.95,
          colorRGB,
        }
      )
      // Thin upper eyelid fold crease above the lash line
      drawCharcoalStroke(
        charCtx,
        [
          [243, 139],
          [271, 136],
          [301, 138],
        ],
        {
          seed: 763,
          width: 2.2,
          passes: 2,
          jitter: 1.3,
          density: 1.2,
          alpha: 0.68,
          colorRGB,
        }
      )

      // =========================================================================
      // LAYER 5: TINY VERTICAL NOSE DASH & SHORT FLAT DEADPAN MOUTH
      // =========================================================================

      drawCharcoalStroke(
        charCtx,
        [
          [219, 190],
          [218, 197],
        ],
        {
          seed: 801,
          width: 2.8,
          passes: 3,
          jitter: 1.0,
          density: 1.5,
          alpha: 0.88,
          colorRGB,
        }
      )

      drawCharcoalStroke(
        charCtx,
        [
          [211, 219],
          [220, 219],
          [229, 219],
        ],
        {
          seed: 802,
          width: 3.3,
          passes: 4,
          jitter: 1.1,
          density: 1.65,
          alpha: 0.92,
          colorRGB,
        }
      )

      // =========================================================================
      // LAYER 6: JAGGED OVERLAPPING BANGS OVER FOREHEAD, EYES & NOSE BRIDGE
      // =========================================================================

      const overlappingBangs = [
        // Far-left temple jagged lock overlapping outer left eyelid
        [
          [146, 4],
          [140, 68],
          [133, 138],
          [146, 106],
          [154, 156],
          [164, 94],
        ],
        // Mid-left overlapping triangular bangs cutting across left eyelid
        [
          [166, 2],
          [162, 72],
          [158, 146],
          [174, 90],
          [182, 150],
          [192, 78],
        ],
        // Center-left sharp bang dropping down between the eyes
        [
          [190, 4],
          [192, 76],
          [196, 166],
          [210, 96],
        ],
        // Signature long center V-bang hanging lowest over the bridge of the nose
        [
          [206, 2],
          [206, 84],
          [210, 178],
          [226, 98],
          [232, 74],
        ],
        // Center-right overlapping triangular bang cutting over inner right eyelid
        [
          [232, 4],
          [236, 78],
          [242, 154],
          [254, 88],
          [262, 146],
          [270, 80],
        ],
        // Right temple jagged bangs overlapping outer right eyelid
        [
          [268, 6],
          [276, 78],
          [282, 152],
          [290, 98],
          [300, 158],
          [302, 78],
        ],
      ]

      overlappingBangs.forEach((pts, idx) => {
        drawCharcoalStroke(charCtx, pts, {
          seed: 900 + idx * 17,
          width: 4.1,
          passes: 4,
          jitter: 1.8,
          density: 1.6,
          alpha: 0.9,
          colorRGB,
        })
      })

      // Rough charcoal pencil shading inside the overlapping bangs
      const bangScribbles = [
        [
          [152, 16],
          [144, 84],
          [156, 58],
          [148, 120],
        ],
        [
          [182, 10],
          [176, 80],
          [186, 56],
          [180, 118],
        ],
        [
          [202, 12],
          [202, 102],
          [214, 78],
          [210, 154],
        ],
        [
          [222, 16],
          [218, 86],
          [230, 64],
          [224, 116],
        ],
        [
          [250, 14],
          [254, 86],
          [244, 66],
          [250, 124],
        ],
        [
          [280, 20],
          [286, 90],
          [276, 70],
          [284, 126],
        ],
      ]

      bangScribbles.forEach((pts, idx) => {
        drawCharcoalStroke(charCtx, pts, {
          seed: 950 + idx * 21,
          width: 3.1,
          passes: 3,
          jitter: 1.9,
          density: 1.35,
          alpha: 0.74,
          grain: 0.78,
          colorRGB,
        })
      })
    }

    function setupHighDPICharacterCanvas() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      charCanvas.width = 440 * dpr
      charCanvas.height = 350 * dpr
      charCtx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    function onMove(event: MouseEvent) {
      const rect = charCanvas.getBoundingClientRect()
      const centerX = rect.left + rect.width / 2
      const centerY = rect.top + rect.height * 0.44
      const normX = (event.clientX - centerX) / (window.innerWidth * 0.45)
      const normY = (event.clientY - centerY) / (window.innerHeight * 0.45)
      targetEyeX = Math.max(-5.2, Math.min(5.2, normX * 5.2))
      targetEyeY = Math.max(-3.2, Math.min(3.2, normY * 3.2))
    }

    function animate() {
      const dx = targetEyeX - currentEyeX
      const dy = targetEyeY - currentEyeY
      if (Math.abs(dx) > 0.02 || Math.abs(dy) > 0.02) {
        currentEyeX += dx * 0.14
        currentEyeY += dy * 0.14
        renderCharacterCanvas()
      }
      frame = requestAnimationFrame(animate)
    }

    const root = charCanvas.closest("[data-marketing]")
    const observer = new MutationObserver(() => {
      colors = inkColors(charCanvas)
      renderCharacterCanvas()
    })
    if (root)
      observer.observe(root, {
        attributes: true,
        attributeFilter: ["data-ink"],
      })

    setupHighDPICharacterCanvas()
    renderCharacterCanvas()
    frame = requestAnimationFrame(animate)
    document.addEventListener("mousemove", onMove)
    window.addEventListener("resize", () => {
      setupHighDPICharacterCanvas()
      renderCharacterCanvas()
    })
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener("mousemove", onMove)
      observer.disconnect()
    }
  }, [])

  return (
    <div className="relative mx-auto w-full max-w-[440px] select-none">
      <div className="pointer-events-none relative z-10 -mb-3 flex flex-col items-center text-center leading-none select-none">
        <div className="flex flex-col items-center font-sketch opacity-80">
          {years.map((row) => (
            <div
              key={row.year}
              className="relative inline-block px-2 leading-[1.08]"
              style={{
                fontSize: `${row.fontSize}px`,
                transform: `rotate(${row.tilt}deg)`,
              }}
            >
              <span>{row.year} will be my year</span>
              <span
                aria-hidden
                className="absolute top-1/2 -right-[4%] -left-[4%] rounded-full bg-current opacity-90"
                style={{
                  height: `${row.strike}px`,
                  transform: `rotate(${(-Number(row.tilt) * 1.4).toFixed(2)}deg)`,
                }}
              />
            </div>
          ))}
        </div>
        <p className="font-sketch mt-1 text-[27px] leading-none font-bold tracking-tight sm:text-[33px]">
          2027 will be my year fr
        </p>
      </div>
      <canvas
        ref={canvasRef}
        width={440}
        height={350}
        className="block h-auto w-full max-w-[440px]"
      />
    </div>
  )
}
