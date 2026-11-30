"use client"

import { Eraser, Moon, Pencil, Sun, SunMoon } from "lucide-react"
import Link from "next/link"
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type MutableRefObject,
} from "react"

type Toast = { title: string; message: string } | null

const ToastContext = createContext<(title: string, message: string) => void>(
  () => {}
)

export function useSketchToast() {
  return useContext(ToastContext)
}

export function requestSandboxTask(name: string) {
  window.dispatchEvent(new CustomEvent("kompyutah-spawn", { detail: name }))
}

export function MarketingShell({ children }: { children: React.ReactNode }) {
  const [ink, setInk] = useState(false)
  const [toast, setToast] = useState<Toast>(null)
  const hideTimer = useRef<number | null>(null)
  const clearDoodle = useRef<() => void>(() => {})

  function showToast(title: string, message: string) {
    setToast({ title, message })
    if (hideTimer.current) window.clearTimeout(hideTimer.current)
    hideTimer.current = window.setTimeout(() => setToast(null), 3400)
  }

  function toggleInk() {
    setInk((value) => {
      const next = !value
      showToast(
        next ? "Ink on Dark Mode" : "Crisp Paper Mode",
        next
          ? "Switched to midnight charcoal canvas."
          : "Switched to pure white sketchbook paper."
      )
      return next
    })
  }

  useEffect(() => {
    function onSpawn(event: Event) {
      const name = (event as CustomEvent<string>).detail
      document.getElementById("sandbox")?.scrollIntoView({ behavior: "smooth" })
      window.setTimeout(() => {
        window.dispatchEvent(new CustomEvent("kompyutah-run", { detail: name }))
      }, 450)
    }
    window.addEventListener("kompyutah-spawn", onSpawn)
    return () => window.removeEventListener("kompyutah-spawn", onSpawn)
  }, [])

  return (
    <ToastContext.Provider value={showToast}>
      <div
        data-marketing
        data-ink={ink ? "ink" : "paper"}
        className="antialiased"
      >
        <svg className="hidden" width="0" height="0" aria-hidden="true">
          <defs>
            <filter
              id="charcoal-filter"
              x="-10%"
              y="-10%"
              width="120%"
              height="120%"
            >
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.06"
                numOctaves="3"
                result="noise"
                seed="7"
              />
              <feDisplacementMap
                in="SourceGraphic"
                in2="noise"
                scale="3.2"
                xChannelSelector="R"
                yChannelSelector="G"
              />
            </filter>
            <filter
              id="sketch-line-filter"
              x="-5%"
              y="-5%"
              width="110%"
              height="110%"
            >
              <feTurbulence
                type="turbulence"
                baseFrequency="0.03"
                numOctaves="2"
                result="turb"
                seed="3"
              />
              <feDisplacementMap
                in="SourceGraphic"
                in2="turb"
                scale="2"
                xChannelSelector="R"
                yChannelSelector="G"
              />
            </filter>
          </defs>
        </svg>

        <div
          className={`fixed bottom-5 right-5 z-50 max-w-sm transform transition-all duration-300 ${toast ? "" : "hidden"}`}
        >
          <div className="sketch-box flex items-center gap-3 px-5 py-3">
            <Pencil className="size-5" aria-hidden />
            <div>
              <p className="font-sketch text-base leading-tight font-bold">
                {toast?.title}
              </p>
              <p className="font-mono mt-0.5 text-xs opacity-80">
                {toast?.message}
              </p>
            </div>
          </div>
        </div>

        <header className="nav-bar sticky top-0 z-40 border-b-2 border-current backdrop-blur-sm">
          <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
            <Link href="/" className="group flex items-center gap-3">
              <div className="sketch-box flex h-11 w-11 items-center justify-center transition-transform group-hover:-rotate-3">
                <LogoMark />
              </div>
              <div>
                <span className="font-sketch block text-2xl leading-none font-bold tracking-tight">
                  Kompyutah
                </span>
                <span className="font-mono text-[11px] opacity-75">
                  v0.9.4 // cloud-gui-vm
                </span>
              </div>
            </Link>

            <nav className="hidden items-center gap-6 font-mono text-sm md:flex">
              <a
                href="#sandbox"
                className="px-2 py-1 underline decoration-wavy underline-offset-4 hover:underline"
              >
                [live_sandbox]
              </a>
              <a
                href="#architecture"
                className="px-2 py-1 underline decoration-wavy underline-offset-4 hover:underline"
              >
                [architecture]
              </a>
              <a
                href="#pricing"
                className="px-2 py-1 underline decoration-wavy underline-offset-4 hover:underline"
              >
                [pricing]
              </a>
              <a
                href="#doodle-footer"
                className="px-2 py-1 underline decoration-wavy underline-offset-4 hover:underline"
              >
                [sketchpad]
              </a>
            </nav>

            <div className="flex items-center gap-3">
              <button
                type="button"
                title="Invert Paper Mode"
                className="sketch-btn flex items-center gap-1.5 p-2.5 font-mono text-sm"
                onClick={toggleInk}
                aria-pressed={ink}
              >
                {ink ? (
                  <Sun className="size-4" aria-hidden />
                ) : (
                  <Moon className="size-4" aria-hidden />
                )}
                <span className="hidden text-xs sm:inline">ink_mode</span>
              </button>
              <Link
                href="/auth/sign-in"
                className="sketch-btn px-3 py-2 font-mono text-xs font-bold"
              >
                sign_in()
              </Link>
              <button
                type="button"
                className="sketch-btn-inverted px-4 py-2 font-mono text-xs font-bold sm:text-sm"
                onClick={() => requestSandboxTask("Deploy staging container")}
              >
                spawn_desktop()
              </button>
            </div>
          </div>
        </header>

        <main>{children}</main>

        <footer
          id="doodle-footer"
          className="mt-12 border-t-2 border-current pt-12 pb-16"
        >
          <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
            <div className="space-y-4 lg:col-span-5">
              <div className="flex items-center gap-2">
                <span className="font-sketch text-3xl font-bold">
                  Kompyutah
                </span>
                <span className="font-mono rounded border border-current px-2 py-0.5 text-xs">
                  2026 // EOF
                </span>
              </div>
              <p className="font-hand text-xl opacity-85">
                Hand-drawn in spirit, hardware-isolated in production. Give your
                AI agents a real desktop so you can finally log off.
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  className="sketch-btn inline-flex items-center gap-1.5 px-4 py-2 font-mono text-xs font-bold"
                  onClick={toggleInk}
                >
                  <SunMoon className="size-3.5" aria-hidden />
                  Toggle Paper / Ink Mode
                </button>
                <button
                  type="button"
                  className="sketch-btn inline-flex items-center gap-1.5 px-4 py-2 font-mono text-xs"
                  onClick={() => clearDoodle.current()}
                >
                  <Eraser className="size-3.5" aria-hidden />
                  Clear Doodle Pad
                </button>
              </div>
              <p className="font-mono pt-4 text-xs opacity-60">
                $ exit 0 // Process finished with zero local casualties.
              </p>
            </div>
            <div className="lg:col-span-7">
              <DoodlePad clearRef={clearDoodle} />
            </div>
          </div>
        </footer>
      </div>
    </ToastContext.Provider>
  )
}

function LogoMark() {
  return (
    <svg
      viewBox="0 0 64 64"
      className="charcoal-stroke h-8 w-8 fill-none stroke-current"
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M16 44 C10 44, 7 38, 10 33 C11 28, 16 26, 20 27 L22 17 L29 24 C32 23, 35 23, 38 24 L45 17 L47 27 C52 27, 56 32, 55 37 C54 42, 49 44, 44 44 Z" />
      <path d="M24 34 L29 34" />
      <path d="M36 34 L41 34" />
      <path d="M30 38 Q32.5 41 35 38" />
    </svg>
  )
}

function DoodlePad({ clearRef }: { clearRef: MutableRefObject<() => void> }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)
  const last = useRef({ x: 0, y: 0 })

  function inkColor() {
    const canvas = canvasRef.current
    if (!canvas) return "#111111"
    return (
      getComputedStyle(canvas).getPropertyValue("--fg-ink").trim() || "#111111"
    )
  }

  function hint() {
    const canvas = canvasRef.current
    const context = canvas?.getContext("2d")
    if (!canvas || !context) return
    const muted =
      getComputedStyle(canvas).getPropertyValue("--fg-muted").trim() || "#666"
    context.font = '18px "Architects Daughter", cursive'
    context.fillStyle = muted
    context.fillText("~ sketch a mini anime cat or diagram here ~", 18, 32)
  }

  function resize() {
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    canvas.width = rect.width
    canvas.height = rect.height
    hint()
  }

  useEffect(() => {
    resize()
    window.addEventListener("resize", resize)
    return () => window.removeEventListener("resize", resize)
  }, [])

  useEffect(() => {
    clearRef.current = () => {
      const canvas = canvasRef.current
      const context = canvas?.getContext("2d")
      if (!canvas || !context) return
      context.clearRect(0, 0, canvas.width, canvas.height)
      hint()
    }
  }, [clearRef])

  function point(event: React.PointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    return { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }

  function start(event: React.PointerEvent<HTMLCanvasElement>) {
    event.currentTarget.setPointerCapture(event.pointerId)
    drawing.current = true
    last.current = point(event)
  }

  function move(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return
    const canvas = canvasRef.current
    const context = canvas?.getContext("2d")
    if (!context) return
    const next = point(event)
    context.strokeStyle = inkColor()
    context.lineCap = "round"
    context.lineJoin = "round"
    context.lineWidth = 2.6
    context.beginPath()
    context.moveTo(last.current.x, last.current.y)
    context.lineTo(next.x, next.y)
    context.stroke()
    context.lineWidth = 1.1
    context.beginPath()
    context.moveTo(
      last.current.x + (Math.random() - 0.5) * 2.5,
      last.current.y + (Math.random() - 0.5) * 2.5
    )
    context.lineTo(
      next.x + (Math.random() - 0.5) * 2.5,
      next.y + (Math.random() - 0.5) * 2.5
    )
    context.stroke()
    last.current = next
  }

  function end() {
    drawing.current = false
  }

  return (
    <div className="sketch-box p-3">
      <div className="mb-2 flex items-center justify-between px-1 font-mono text-xs">
        <span className="inline-flex items-center gap-1 font-bold">
          <Pencil className="size-3.5" aria-hidden />
          margin_doodle.pad (draw anything here!)
        </span>
        <span className="opacity-70">charcoal brush: 3px</span>
      </div>
      <canvas
        ref={canvasRef}
        className="h-44 w-full cursor-crosshair touch-none rounded-lg border-2 border-dashed border-current"
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
      />
    </div>
  )
}
