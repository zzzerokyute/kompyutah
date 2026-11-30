"use client"

import { Check, Play } from "lucide-react"
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react"

import { requestSandboxTask } from "@/components/marketing/shell"

const quotes = [
  `"i haven't slept since 2024... let the cloud VM run the selenium script."`,
  `"2027 will be my year fr... once my agents stop hallucinating CSS."`,
  `"why run docker locally when you can fork 10 cloud desktops in 140ms?"`,
  `"status: caffeinated. DISPLAY=:99 is humming nicely."`,
]

export function Hero() {
  const [quote, setQuote] = useState(0)
  const [pupil, setPupil] = useState({ x: 0, y: 0 })
  const mascotRef = useRef<SVGSVGElement>(null)

  useEffect(() => {
    function onMove(event: MouseEvent) {
      const rect = mascotRef.current?.getBoundingClientRect()
      if (!rect) return
      const centerX = rect.left + rect.width / 2
      const centerY = rect.top + rect.height / 2
      const deltaX = (event.clientX - centerX) / (window.innerWidth / 2)
      const deltaY = (event.clientY - centerY) / (window.innerHeight / 2)
      const maxOffset = 4.5
      setPupil({
        x: Math.max(-maxOffset, Math.min(maxOffset, deltaX * maxOffset * 1.4)),
        y: Math.max(-maxOffset, Math.min(maxOffset, deltaY * maxOffset * 1.4)),
      })
    }
    document.addEventListener("mousemove", onMove)
    return () => document.removeEventListener("mousemove", onMove)
  }, [])

  const pupilStyle = { transform: `translate(${pupil.x}px, ${pupil.y}px)` }

  return (
    <section className="relative overflow-hidden pt-10 pb-16 lg:pt-16 lg:pb-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-6">
            <div className="hatch-pattern inline-block rounded-xl border-2 border-dashed border-current p-4 sm:p-5">
              <div className="font-sketch space-y-1.5 text-lg opacity-75 select-none sm:text-xl">
                <div>
                  <span className="hand-strike">
                    local setup will work on first try
                  </span>
                </div>
                <div>
                  <span className="hand-strike-alt">
                    no playwright dependency hell
                  </span>
                </div>
                <div>
                  <span className="hand-strike">
                    agent won&apos;t rm -rf my home dir
                  </span>
                </div>
                <div>
                  <span className="hand-strike-alt">
                    my laptop fans won&apos;t sound like a jet
                  </span>
                </div>
              </div>
              <div className="mt-3 border-t-2 border-current pt-2">
                <p className="font-sketch text-2xl font-bold tracking-wide sm:text-3xl">
                  cloud agents will save me fr ✍️
                </p>
              </div>
            </div>

            <h1 className="font-sketch text-4xl leading-[1.12] font-bold sm:text-5xl lg:text-6xl">
              Your AI agents deserve their own messy desktop.
            </h1>

            <p className="font-hand max-w-xl text-xl leading-relaxed opacity-90 sm:text-2xl">
              Ephemeral cloud microVMs with full{" "}
              <span className="underline decoration-wavy">X11/Wayland GUI</span>
              , real Chrome browser, bash terminal, and persistent
              filesystem—spun up in{" "}
              <span className="font-mono rounded border border-current px-1.5 py-0.5 font-bold">
                380ms
              </span>{" "}
              for autonomous agents.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                className="sketch-btn-inverted inline-flex items-center gap-2 px-6 py-3.5 font-sketch text-lg font-bold"
                onClick={() => requestSandboxTask("Deploy staging container")}
              >
                <span>Launch Cloud Sandbox</span>
                <span>-&gt;</span>
              </button>
              <button
                type="button"
                className="sketch-btn inline-flex items-center gap-2 px-6 py-3.5 font-sketch text-lg font-bold"
                onClick={() => requestSandboxTask("Scrape & summarize HN")}
              >
                <Play className="size-4" aria-hidden />
                <span>Watch Agent Cook</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-2 font-mono text-xs opacity-80">
              <span className="inline-flex items-center gap-1">
                <Check className="size-3" aria-hidden /> Firecracker Isolation
              </span>
              <span className="inline-flex items-center gap-1">
                <Check className="size-3" aria-hidden /> WebRTC Live View
              </span>
              <span className="inline-flex items-center gap-1">
                <Check className="size-3" aria-hidden /> Python / TS SDK
              </span>
            </div>
          </div>

          <div className="relative flex flex-col items-center justify-center lg:col-span-6">
            <button
              type="button"
              className="sketch-box hover-wobble group relative z-20 mb-3 max-w-xs cursor-pointer px-5 py-3 text-center sm:max-w-sm"
              onClick={() => setQuote((index) => (index + 1) % quotes.length)}
            >
              <p className="font-sketch text-base font-bold sm:text-lg">
                {quotes[quote]}
              </p>
              <span className="mt-1 block font-mono text-[10px] opacity-60">
                (click me to poke operator)
              </span>
              <svg
                className="paper-fill absolute -bottom-5 left-1/2 h-6 w-6 -translate-x-1/2 stroke-current"
                viewBox="0 0 24 24"
                strokeWidth="2.5"
              >
                <path
                  d="M4 2 L12 18 L20 2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>

            <div className="relative mx-auto w-full max-w-[440px] select-none">
              <Mascot svgRef={mascotRef} pupilStyle={pupilStyle} />
              <div className="sketch-box relative z-10 mx-2 -mt-12 p-3 sm:mx-6">
                <div className="mb-2 flex items-center justify-between border-b-2 border-current pb-1.5">
                  <div className="flex items-center gap-1.5">
                    <span className="inline-block h-3 w-3 rounded-full border-2 border-current" />
                    <span className="inline-block h-3 w-3 rounded-full border-2 border-current" />
                    <span className="ml-1 font-mono text-xs font-bold">
                      vm://kompyutah-01 (DISPLAY=:99)
                    </span>
                  </div>
                  <span className="font-mono rounded border border-current px-1.5 py-0.5 text-[11px]">
                    LIVE
                  </span>
                </div>
                <div className="space-y-1 font-mono text-xs sm:text-sm">
                  <p>
                    <span className="opacity-60">$</span> kompyutah spawn
                    --image ubuntu-gui-24.04
                  </p>
                  <p className="inline-flex items-center gap-1 font-bold">
                    <Check className="size-3.5" aria-hidden />
                    microVM booted in 342ms (4 vCPU, 16GB RAM)
                  </p>
                  <p className="opacity-80">
                    &gt; agent_cursor attached to X11 display...
                    <span className="cursor-blink">█</span>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

function Mascot({
  svgRef,
  pupilStyle,
}: {
  svgRef: RefObject<SVGSVGElement | null>
  pupilStyle: CSSProperties
}) {
  return (
    <svg
      id="anime-mascot-svg"
      ref={svgRef}
      viewBox="0 0 420 390"
      className="h-auto w-full overflow-visible"
    >
      <g
        className="charcoal-stroke stroke-current opacity-20"
        fill="none"
        strokeWidth="2"
        strokeLinecap="round"
      >
        <path d="M55 95 C30 140, 25 220, 45 280" />
        <path d="M365 95 C390 140, 395 220, 375 280" />
        <path d="M80 50 L105 70 M340 50 L315 70" />
        <text
          x="35"
          y="130"
          fontFamily="Courier Prime"
          fontSize="16"
          fill="currentColor"
        >
          $_
        </text>
        <text
          x="360"
          y="150"
          fontFamily="Courier Prime"
          fontSize="16"
          fill="currentColor"
        >
          {"{ }"}
        </text>
        <text
          x="45"
          y="240"
          fontFamily="Courier Prime"
          fontSize="14"
          fill="currentColor"
        >
          :99
        </text>
      </g>
      <g
        className="charcoal-stroke stroke-current"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <g fill="none" strokeWidth="3.5">
          <path d="M125 90 C95 140, 72 225, 62 315" />
          <path d="M115 125 C88 180, 78 245, 75 320" />
          <path d="M132 140 C108 195, 95 260, 92 318" />
          <path d="M105 160 C82 210, 68 265, 54 310" />
          <path
            d="M98 180 L84 220 M106 195 L90 245 M114 215 L100 265 M88 235 L74 285 M122 230 L110 290"
            strokeWidth="2.5"
          />
          <path d="M295 90 C325 140, 348 225, 358 315" />
          <path d="M305 125 C332 180, 342 245, 345 320" />
          <path d="M288 140 C312 195, 325 260, 328 318" />
          <path d="M315 160 C338 210, 352 265, 366 310" />
          <path
            d="M322 180 L336 220 M314 195 L330 245 M306 215 L320 265 M332 235 L346 285 M298 230 L310 290"
            strokeWidth="2.5"
          />
        </g>
        <g fill="var(--bg-paper)" strokeWidth="3.5">
          <path d="M182 252 L180 292 L240 292 L238 252" />
          <path
            d="M186 260 L202 268 M192 266 L210 274 M228 260 L215 267"
            strokeWidth="2"
            fill="none"
          />
          <path
            d="M115 325 C135 295, 165 288, 182 288 L238 288 C255 288, 285 295, 305 325"
            fill="var(--bg-paper)"
          />
          <path d="M175 290 L210 318 L245 290" fill="none" strokeWidth="2.8" />
        </g>
        <path
          d="M132 145 C128 195, 145 232, 210 262 C275 232, 292 195, 288 145"
          fill="var(--bg-paper)"
          strokeWidth="4"
        />
        <path
          d="M135 165 C136 205, 155 234, 210 259"
          fill="none"
          strokeWidth="1.8"
          opacity="0.7"
        />
        <g id="left-eye-group">
          <path
            d="M146 172 Q170 165 192 175 Q186 196 168 196 Q150 196 146 172 Z"
            fill="var(--bg-paper)"
            strokeWidth="2.5"
          />
          <path d="M141 170 Q170 162 195 174" fill="none" strokeWidth="5" />
          <path d="M144 175 Q170 168 192 177" fill="none" strokeWidth="2.5" />
          <g
            id="pupil-left"
            className="transition-transform duration-75 ease-out"
            style={pupilStyle}
          >
            <circle cx="171" cy="182" r="10.5" fill="none" strokeWidth="3.2" />
            <circle cx="171" cy="182" r="5" fill="currentColor" />
            <circle
              cx="167"
              cy="178"
              r="2.2"
              fill="var(--bg-paper)"
              stroke="none"
            />
          </g>
          <path
            d="M153 202 Q168 205 182 201"
            fill="none"
            strokeWidth="1.8"
            opacity="0.75"
          />
        </g>
        <g id="right-eye-group">
          <path
            d="M228 175 Q250 165 274 172 Q270 196 252 196 Q234 196 228 175 Z"
            fill="var(--bg-paper)"
            strokeWidth="2.5"
          />
          <path d="M225 174 Q250 162 279 170" fill="none" strokeWidth="5" />
          <path d="M228 177 Q250 168 276 175" fill="none" strokeWidth="2.5" />
          <g
            id="pupil-right"
            className="transition-transform duration-75 ease-out"
            style={pupilStyle}
          >
            <circle cx="249" cy="182" r="10.5" fill="none" strokeWidth="3.2" />
            <circle cx="249" cy="182" r="5" fill="currentColor" />
            <circle
              cx="245"
              cy="178"
              r="2.2"
              fill="var(--bg-paper)"
              stroke="none"
            />
          </g>
          <path
            d="M238 201 Q252 205 267 202"
            fill="none"
            strokeWidth="1.8"
            opacity="0.75"
          />
        </g>
        <path d="M148 156 L186 161" fill="none" strokeWidth="2.8" />
        <path d="M234 161 L272 156" fill="none" strokeWidth="2.8" />
        <path d="M209 203 L207 209" fill="none" strokeWidth="2.4" />
        <path d="M201 231 L219 231" fill="none" strokeWidth="3" />
        <g fill="var(--bg-paper)" strokeWidth="3.5">
          <path
            d="M112 155 L124 92 L145 128 L158 75 L176 138 L192 68 L206 168 L218 76 L232 145 L252 74 L266 135 L286 86 L308 155"
            fill="none"
            strokeWidth="3.8"
          />
          <path d="M132 122 L138 174 L149 135" fill="none" strokeWidth="3" />
          <path d="M162 115 L168 166 L179 124" fill="none" strokeWidth="3" />
          <path d="M196 112 L205 184 L215 118" fill="none" strokeWidth="3.4" />
          <path d="M235 118 L244 168 L254 122" fill="none" strokeWidth="3" />
          <path d="M268 122 L276 172 L286 128" fill="none" strokeWidth="3" />
          <path
            d="M150 96 L154 118 M185 88 L188 116 M224 92 L222 118 M258 95 L254 120"
            fill="none"
            strokeWidth="2.2"
          />
        </g>
      </g>
    </svg>
  )
}
