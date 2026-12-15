"use client"

import { Eraser, Moon, Pencil, Sun, Terminal, Wifi } from "lucide-react"
import { AnimatePresence, MotionConfig, motion } from "motion/react"
import Link from "next/link"
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type MutableRefObject,
} from "react"

import { AnnouncementBar } from "@/components/marketing/announcement-bar"
import { FolderWordmark } from "@/components/marketing/folder-wordmark"
import {
  HeroSoundButton,
  HeroSoundProvider,
} from "@/components/marketing/hero-sound"
import { SPRING_BOUNCY } from "@/components/marketing/motion-primitives"
import { authClient } from "@/lib/auth-client"
import { CONNECT_LINKS, CONTACT_EMAIL } from "@/lib/official-links"
import { SECURITY_POLICY_URL } from "@/lib/security-txt"

type Toast = { title: string; message: string } | null
type PenTone = "sumi" | "crimson" | "pen"
type MarketingSessionState = {
  isSignedIn: boolean
  isPending: boolean
}

const ToastContext = createContext<(title: string, message: string) => void>(
  () => {}
)
const MarketingSessionContext = createContext<MarketingSessionState>({
  isSignedIn: false,
  isPending: true,
})

export function useSketchToast() {
  return useContext(ToastContext)
}

export function useMarketingSession() {
  return useContext(MarketingSessionContext)
}

export function MarketingShell({ children }: { children: React.ReactNode }) {
  const { data: session, isPending } = authClient.useSession()
  const isSignedIn = Boolean(session?.user)
  const [ink, setInk] = useState(false)
  const [clock, setClock] = useState("")
  const [toast, setToast] = useState<Toast>(null)
  const hideTimer = useRef<number | null>(null)
  const clearDoodle = useRef<() => void>(() => {})

  function showToast(title: string, message: string) {
    setToast({ title, message })
    if (hideTimer.current) window.clearTimeout(hideTimer.current)
    hideTimer.current = window.setTimeout(() => setToast(null), 3200)
  }

  function toggleInk() {
    setInk((value) => !value)
  }

  useEffect(() => {
    const formatClock = () =>
      new Intl.DateTimeFormat("en-US", {
        hour: "numeric",
        minute: "2-digit",
      }).format(new Date())

    setClock(formatClock())
    const interval = window.setInterval(() => setClock(formatClock()), 15_000)
    return () => window.clearInterval(interval)
  }, [])

  return (
    <MarketingSessionContext.Provider value={{ isSignedIn, isPending }}>
      <ToastContext.Provider value={showToast}>
        <HeroSoundProvider>
          <MotionConfig reducedMotion="user">
            <div
              data-marketing
              data-ink={ink ? "ink" : "paper"}
              className="antialiased"
            >
              <div
                role="status"
                aria-live="polite"
                className="pointer-events-none fixed right-5 bottom-5 z-50 max-w-xs"
              >
                <AnimatePresence mode="wait">
                  {toast ? (
                    <motion.div
                      key={`${toast.title}-${toast.message}`}
                      initial={{ opacity: 0, y: 18, scale: 0.92 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 10, scale: 0.95 }}
                      transition={SPRING_BOUNCY}
                      className="os-window pointer-events-auto flex items-start gap-2.5 px-4 py-3"
                    >
                      <Pencil
                        className="mt-0.5 size-3.5 shrink-0 text-[var(--accent-cobalt)]"
                        aria-hidden
                      />
                      <div>
                        <p className="text-xs font-semibold tracking-tight">
                          {toast.title}
                        </p>
                        <p className="font-mono mt-0.5 text-[11px] text-[var(--fg-muted)]">
                          {toast.message}
                        </p>
                      </div>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </div>

              <div
                className="pointer-events-none fixed right-2 bottom-7 z-50 -rotate-[32deg]"
                aria-hidden
              >
                <div
                  className="flex h-8 items-center rounded-full border border-[#c6a36e] px-1.5 shadow-[0_2px_0_rgba(110,74,28,0.22),inset_0_1px_0_rgba(255,255,255,0.55)]"
                  style={{
                    backgroundColor: "#e8c89a",
                    backgroundImage:
                      "repeating-linear-gradient(90deg, transparent 0 2px, rgba(130,88,36,0.16) 2px 3px), repeating-linear-gradient(0deg, transparent 0 2px, rgba(130,88,36,0.16) 2px 3px)",
                  }}
                >
                  <span
                    className="rounded-[3px] px-2.5 py-1 font-mono text-[10px] font-medium tracking-wide text-[#6a4524] uppercase"
                    style={{
                      backgroundColor: "#f4e4c8",
                      backgroundImage:
                        "radial-gradient(circle, rgba(150,100,50,0.35) 0.55px, transparent 0.7px)",
                      backgroundSize: "4px 4px",
                    }}
                  >
                    public preview
                  </span>
                </div>
              </div>

              <AnnouncementBar />

              <header className="sticky top-0 z-40 h-9 border-b border-[var(--border-subtle)] bg-[var(--bg-paper)]/85 backdrop-blur-md">
                <div className="relative mx-auto flex h-full max-w-7xl items-center justify-between px-4 text-xs sm:px-6">
                  <div className="flex items-center gap-5">
                    <Link
                      href="/"
                      className="font-semibold tracking-tight text-[var(--fg-ink)] transition-opacity hover:opacity-75"
                    >
                      kompyutah
                    </Link>
                    <Link
                      href="/docs"
                      className="text-[var(--fg-muted)] transition-colors hover:text-[var(--fg-ink)] md:hidden"
                    >
                      docs
                    </Link>
                    <nav className="hidden items-center gap-4 text-[var(--fg-muted)] md:flex">
                      <Link
                        href="/docs"
                        className="transition-colors hover:text-[var(--fg-ink)]"
                      >
                        docs
                      </Link>
                      <Link
                        href="/#sandbox"
                        className="transition-colors hover:text-[var(--fg-ink)]"
                      >
                        sandbox
                      </Link>
                      <Link
                        href="/#how-it-works"
                        className="transition-colors hover:text-[var(--fg-ink)]"
                      >
                        how it works
                      </Link>
                      <Link
                        href="/#pricing"
                        className="transition-colors hover:text-[var(--fg-ink)]"
                      >
                        pricing
                      </Link>
                      <Link
                        href="/#faq"
                        className="transition-colors hover:text-[var(--fg-ink)]"
                      >
                        faq
                      </Link>
                    </nav>
                  </div>

                  <Link
                    href="/"
                    aria-label="kompyutah home"
                    className="absolute left-1/2 -translate-x-1/2 text-[var(--fg-ink)] transition-transform hover:scale-105"
                  >
                    <LogoMark />
                  </Link>

                  <div className="flex items-center gap-3 sm:gap-4">
                    <div
                      aria-hidden="true"
                      className="hidden items-center gap-2.5 text-[var(--fg-muted)]/80 md:flex"
                    >
                      <Wifi className="size-3.5" />
                      <Terminal className="size-3.5" />
                    </div>
                    {clock ? (
                      <span className="hidden font-mono text-[11px] text-[var(--fg-muted)] tabular-nums sm:inline">
                        {clock}
                      </span>
                    ) : null}
                    <HeroSoundButton />
                    <button
                      type="button"
                      title={
                        ink ? "Switch to paper mode" : "Switch to ink mode"
                      }
                      aria-label={
                        ink ? "Switch to paper mode" : "Switch to ink mode"
                      }
                      aria-pressed={ink}
                      onClick={toggleInk}
                      className="flex size-6 items-center justify-center rounded-md text-[var(--fg-muted)] transition-colors hover:bg-[var(--bg-chrome)] hover:text-[var(--fg-ink)]"
                    >
                      {ink ? (
                        <Sun className="size-3.5" aria-hidden />
                      ) : (
                        <Moon className="size-3.5" aria-hidden />
                      )}
                    </button>
                    {isSignedIn ? (
                      <Link
                        href="/desktop"
                        className="font-medium text-[var(--accent-cobalt)] transition-opacity hover:opacity-80"
                      >
                        open desktop
                      </Link>
                    ) : (
                      <>
                        {!isPending ? (
                          <Link
                            href="/auth/sign-in?redirectTo=%2Fdesktop"
                            className="hidden text-[var(--fg-muted)] transition-colors hover:text-[var(--fg-ink)] sm:inline"
                          >
                            sign in
                          </Link>
                        ) : null}
                        <Link
                          href="/auth/sign-in?redirectTo=%2Fdesktop"
                          className="font-medium text-[var(--accent-cobalt)] transition-opacity hover:opacity-80"
                        >
                          get kompyutah
                        </Link>
                      </>
                    )}
                  </div>
                </div>
              </header>

              <main>{children}</main>

              <footer
                id="footer"
                className="mt-10 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] pt-14 pb-10"
              >
                <div className="mx-auto max-w-5xl px-4 sm:px-6">
                  {/* Upper Band: Brand summary + interactive sketchpad.app */}
                  <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
                    <div className="space-y-4 lg:col-span-5">
                      <div className="flex items-center gap-2.5">
                        <LogoMark />
                        <span className="text-lg font-semibold tracking-tight">
                          kompyutah
                        </span>
                      </div>
                      <p className="max-w-sm text-sm leading-relaxed text-[var(--fg-muted)]">
                        a persistent cloud desktop for your ai agent. driven
                        over mcp, watched live in your browser.
                      </p>
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={toggleInk}
                          className="btn-paper inline-flex items-center gap-1.5 px-3 py-1.5 font-mono text-[11px]"
                        >
                          {ink ? (
                            <Sun className="size-3" aria-hidden />
                          ) : (
                            <Moon className="size-3" aria-hidden />
                          )}
                          <span>{ink ? "paper mode" : "ink mode"}</span>
                        </button>
                      </div>
                    </div>

                    <div className="lg:col-span-7">
                      <DoodlePad clearRef={clearDoodle} inkMode={ink} />
                    </div>
                  </div>

                  {/* 4-Column Heyclicky-style Footer Links */}
                  <div className="mt-14 grid grid-cols-2 gap-8 border-t border-[var(--border-subtle)] pt-12 text-xs sm:grid-cols-4">
                    <div className="space-y-2.5">
                      <h3 className="font-semibold tracking-tight text-[var(--fg-ink)]">
                        product
                      </h3>
                      <ul className="space-y-2 text-[var(--fg-muted)]">
                        <li>
                          <Link
                            href="/docs"
                            className="transition-colors hover:text-[var(--fg-ink)]"
                          >
                            docs
                          </Link>
                        </li>
                        <li>
                          <Link
                            href="/#sandbox"
                            className="transition-colors hover:text-[var(--fg-ink)]"
                          >
                            sandbox
                          </Link>
                        </li>
                        <li>
                          <Link
                            href="/#how-it-works"
                            className="transition-colors hover:text-[var(--fg-ink)]"
                          >
                            how it works
                          </Link>
                        </li>
                        <li>
                          <Link
                            href="/#pricing"
                            className="transition-colors hover:text-[var(--fg-ink)]"
                          >
                            pricing
                          </Link>
                        </li>
                        <li>
                          <Link
                            href="/#faq"
                            className="transition-colors hover:text-[var(--fg-ink)]"
                          >
                            faq
                          </Link>
                        </li>
                      </ul>
                    </div>

                    <div className="space-y-2.5">
                      <h3 className="font-semibold tracking-tight text-[var(--fg-ink)]">
                        resources
                      </h3>
                      <ul className="space-y-2 text-[var(--fg-muted)]">
                        <li>
                          <Link
                            href="/legal/privacy"
                            className="transition-colors hover:text-[var(--fg-ink)]"
                          >
                            privacy
                          </Link>
                        </li>
                        <li>
                          <Link
                            href="/legal/terms"
                            className="transition-colors hover:text-[var(--fg-ink)]"
                          >
                            terms
                          </Link>
                        </li>
                        <li>
                          <Link
                            href="/legal/disclaimer"
                            className="transition-colors hover:text-[var(--fg-ink)]"
                          >
                            disclaimer
                          </Link>
                        </li>
                        <li>
                          <a
                            href={SECURITY_POLICY_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="transition-colors hover:text-[var(--fg-ink)]"
                          >
                            security
                          </a>
                        </li>
                        <li>
                          <a
                            href={`mailto:${CONTACT_EMAIL}`}
                            className="transition-colors hover:text-[var(--fg-ink)]"
                          >
                            support
                          </a>
                        </li>
                      </ul>
                    </div>

                    <div className="space-y-2.5">
                      <h3 className="font-semibold tracking-tight text-[var(--fg-ink)]">
                        connect
                      </h3>
                      <ul className="space-y-2 text-[var(--fg-muted)]">
                        <li>
                          <Link
                            href="/links"
                            className="transition-colors hover:text-[var(--fg-ink)]"
                          >
                            official links
                          </Link>
                        </li>
                        {CONNECT_LINKS.map((item) => (
                          <li key={item.label}>
                            <a
                              href={item.href}
                              {...(item.external
                                ? {
                                    target: "_blank",
                                    rel: "noopener noreferrer",
                                  }
                                : {})}
                              className="transition-colors hover:text-[var(--fg-ink)]"
                            >
                              {item.label}
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="space-y-2.5">
                      <h3 className="font-semibold tracking-tight text-[var(--fg-ink)]">
                        disclaimer
                      </h3>
                      <p className="leading-relaxed text-[var(--fg-muted)] italic">
                        *kompyutah desktops run in hardware-isolated microVMs —
                        watch, pause, or wipe your machine anytime*
                      </p>
                      <Link
                        href="/legal/disclaimer"
                        className="inline-block font-mono text-[11px] text-[var(--accent-cobalt)] underline decoration-[var(--border-strong)] underline-offset-4 hover:opacity-80"
                      >
                        read full disclaimer →
                      </Link>
                    </div>
                  </div>

                  {/* Giant Folder-Art Wordmark + Copyright */}
                  <div className="mt-14 space-y-6">
                    <FolderWordmark />
                    <p className="text-center font-mono text-[11px] text-[var(--fg-muted)]">
                      © 2026 Kompyutah
                    </p>
                  </div>
                </div>
              </footer>
            </div>
          </MotionConfig>
        </HeroSoundProvider>
      </ToastContext.Provider>
    </MarketingSessionContext.Provider>
  )
}

function LogoMark() {
  return (
    <svg
      viewBox="0 0 32 32"
      className="size-4.5 fill-none stroke-current"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 10 L7 5 L12 9 H20 L25 5 L27 10 V22 C27 24.2 25.2 26 23 26 H9 C6.8 26 5 24.2 5 22 Z" />
      <path d="M11 16.5 V17.5" />
      <path d="M21 16.5 V17.5" />
      <path d="M14.5 20 Q16 21.5 17.5 20" />
    </svg>
  )
}

const PEN_SWATCHES: {
  id: PenTone
  label: string
  swatchClass: string
  lightHex: string
  darkHex: string
}[] = [
  {
    id: "sumi",
    label: "sumi ink",
    swatchClass: "bg-[#18202B] dark:bg-[#F2F1EC]",
    lightHex: "#18202B",
    darkHex: "#F2F1EC",
  },
  {
    id: "crimson",
    label: "crimson marker",
    swatchClass: "bg-[#D92B2B]",
    lightHex: "#D92B2B",
    darkHex: "#F25C5C",
  },
  {
    id: "pen",
    label: "ballpoint blue",
    swatchClass: "bg-[#2442D8]",
    lightHex: "#2442D8",
    darkHex: "#7BA4FF",
  },
]

function DoodlePad({
  clearRef,
  inkMode,
}: {
  clearRef: MutableRefObject<() => void>
  inkMode: boolean
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)
  const hasDrawn = useRef(false)
  const last = useRef({ x: 0, y: 0 })
  const [pen, setPen] = useState<PenTone>("sumi")
  const [empty, setEmpty] = useState(true)

  const penRef = useRef<PenTone>(pen)
  const inkRef = useRef(inkMode)
  penRef.current = pen
  inkRef.current = inkMode

  function activeColor(): string {
    const swatch =
      PEN_SWATCHES.find((item) => item.id === penRef.current) ?? PEN_SWATCHES[0]
    return inkRef.current ? swatch.darkHex : swatch.lightHex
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

  useEffect(() => {
    clearRef.current = clearCanvas
  }, [clearRef])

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
    const color = activeColor()
    ctx.strokeStyle = color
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
    <div className="os-window overflow-hidden">
      <div className="os-titlebar flex items-center justify-between px-3 py-2">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-[#ff5f57]" />
            <span className="size-2.5 rounded-full bg-[#febc2e]" />
            <span className="size-2.5 rounded-full bg-[#28c840]" />
          </div>
          <span className="font-mono text-[11px] text-[var(--fg-muted)]">
            sketchpad.app — margin doodle
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <div
            className="flex items-center gap-1.5"
            role="group"
            aria-label="Pen color"
          >
            {PEN_SWATCHES.map((swatch) => {
              const selected = pen === swatch.id
              return (
                <button
                  key={swatch.id}
                  type="button"
                  title={swatch.label}
                  aria-label={swatch.label}
                  aria-pressed={selected}
                  onClick={() => setPen(swatch.id)}
                  className={`size-4 rounded-full border transition-transform ${
                    selected
                      ? "scale-110 border-[var(--fg-ink)] ring-2 ring-[var(--accent-cobalt)]/40"
                      : "border-[var(--border-strong)] opacity-70 hover:opacity-100"
                  }`}
                  style={{
                    backgroundColor: inkMode ? swatch.darkHex : swatch.lightHex,
                  }}
                />
              )
            })}
          </div>
          <button
            type="button"
            onClick={clearCanvas}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[11px] text-[var(--fg-muted)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--fg-ink)]"
          >
            <Eraser className="size-3" aria-hidden />
            <span>clear</span>
          </button>
        </div>
      </div>

      <div className="relative bg-[var(--bg-surface)]">
        {empty ? (
          <span
            aria-hidden="true"
            className="font-note pointer-events-none absolute top-3.5 left-4 text-lg text-[var(--fg-muted)] opacity-65 select-none"
          >
            ~ doodle here ~
          </span>
        ) : null}
        <canvas
          ref={canvasRef}
          className="block h-36 w-full cursor-crosshair touch-none"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        />
      </div>
    </div>
  )
}
