"use client"

import { Moon, Pencil, Sun } from "lucide-react"
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useScroll,
  useSpring,
} from "motion/react"
import Link from "next/link"
import { createContext, useContext, useEffect, useRef, useState } from "react"

import { AnnouncementBar } from "@/components/marketing/announcement-bar"
import { usePaperInk } from "@/components/ink-toggle"
import {
  SPRING_BOUNCY,
  SPRING_SNAPPY,
} from "@/components/marketing/motion-primitives"
import { SiteFooter } from "@/components/marketing/site-footer"
import { StickerResetProvider } from "@/components/marketing/sticker-drag"
import { authClient } from "@/lib/auth-client"

type Toast = { title: string; message: string } | null
type MarketingSessionState = {
  isSignedIn: boolean
  isPending: boolean
}

const NAV_LINKS = [
  { label: "docs", href: "/docs" },
  { label: "sandbox", href: "/#sandbox" },
  { label: "how it works", href: "/#how-it-works" },
  { label: "pricing", href: "/#pricing" },
  { label: "faq", href: "/#faq" },
]

export const CTA_CLASS =
  "flex h-9 items-center justify-center gap-1.5 rounded-full bg-[linear-gradient(180deg,#EDF4FF_0%,#D6E7FF_18%,#A2C7FF_50%,#99CBF8_80%,#A2D2F7_100%)] px-4 text-[13px] font-medium tracking-[-0.48px] whitespace-nowrap text-black shadow-[0_10px_24px_#0000001F,inset_0_1px_1px_#FFFFFFCC] outline-1 -outline-offset-[0.5px] outline-k-deep-blue transition-shadow hover:shadow-[0_14px_30px_#00000029,inset_0_1px_1px_#FFFFFFCC] sm:h-10 sm:px-5 sm:text-base"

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
  const { ink, toggle: toggleInk } = usePaperInk()
  const [clock, setClock] = useState("")
  const [toast, setToast] = useState<Toast>(null)
  const hideTimer = useRef<number | null>(null)
  const { scrollYProgress } = useScroll()
  const progress = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 30,
    restDelta: 0.001,
  })

  function showToast(title: string, message: string) {
    setToast({ title, message })
    if (hideTimer.current) window.clearTimeout(hideTimer.current)
    hideTimer.current = window.setTimeout(() => setToast(null), 3200)
  }

  useEffect(() => {
    const formatClock = () =>
      new Intl.DateTimeFormat("en-US", {
        hour: "numeric",
        minute: "2-digit",
      }).format(new Date())

    setClock(formatClock())
    const interval = window.setInterval(formatClock, 15_000)
    return () => window.clearInterval(interval)
  }, [])

  return (
    <MarketingSessionContext.Provider value={{ isSignedIn, isPending }}>
      <ToastContext.Provider value={showToast}>
        <MotionConfig reducedMotion="user">
          <StickerResetProvider>
            <div
              data-marketing
              data-ink={ink ? "ink" : "paper"}
              className="flex min-h-screen w-full flex-col antialiased"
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

              <PublicPreviewStamp />

              <AnnouncementBar />

              <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--bg-paper)]/85 backdrop-blur-md">
                <div className="relative mx-auto grid h-14 w-full max-w-7xl grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 sm:px-6 md:px-8">
                  <div className="flex min-w-0 items-center gap-3 md:gap-5">
                    <Link
                      href="/"
                      className="text-sm font-medium tracking-[-0.4px] whitespace-nowrap text-[var(--fg-ink)] transition-opacity hover:opacity-70"
                    >
                      kompyutah
                    </Link>
                    <Link
                      href="/docs"
                      className="text-xs text-[var(--fg-muted)] transition-colors hover:text-[var(--fg-ink)] md:hidden"
                    >
                      docs
                    </Link>
                    <nav
                      className="hidden items-center gap-4 text-xs md:flex"
                      aria-label="Main"
                    >
                      {NAV_LINKS.map((item) => (
                        <Link
                          key={item.label}
                          href={item.href}
                          className="relative whitespace-nowrap text-[var(--fg-muted)] transition-colors after:absolute after:-bottom-1 after:left-0 after:h-px after:w-full after:origin-left after:scale-x-0 after:bg-k-blue after:transition-transform after:duration-300 hover:text-[var(--fg-ink)] hover:after:scale-x-100"
                        >
                          {item.label}
                        </Link>
                      ))}
                    </nav>
                  </div>

                  <Link
                    href="/"
                    aria-label="kompyutah home"
                    className="justify-self-center text-[var(--fg-ink)] transition-transform hover:scale-105"
                  >
                    <LogoMark />
                  </Link>

                  <div className="flex items-center justify-end gap-2.5 sm:gap-3.5">
                    {clock ? (
                      <span className="hidden font-mono text-[11px] tabular-nums text-[var(--fg-muted)] sm:inline">
                        {clock}
                      </span>
                    ) : null}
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
                      className="flex size-7 items-center justify-center rounded-md text-[var(--fg-muted)] transition-colors hover:bg-[var(--bg-chrome)] hover:text-[var(--fg-ink)]"
                    >
                      {ink ? (
                        <Sun className="size-3.5" aria-hidden />
                      ) : (
                        <Moon className="size-3.5" aria-hidden />
                      )}
                    </button>
                    {isSignedIn ? (
                      <motion.div
                        whileHover={{ y: -1, scale: 1.03 }}
                        whileTap={{ scale: 0.96 }}
                        transition={SPRING_SNAPPY}
                      >
                        <Link href="/desktop" className={CTA_CLASS}>
                          open desktop
                        </Link>
                      </motion.div>
                    ) : (
                      <>
                        {!isPending ? (
                          <Link
                            href="/auth/sign-in?redirectTo=%2Fdesktop"
                            className="hidden text-xs whitespace-nowrap text-[var(--fg-muted)] transition-colors hover:text-[var(--fg-ink)] sm:inline"
                          >
                            sign in
                          </Link>
                        ) : null}
                        <motion.div
                          whileHover={{ y: -1, scale: 1.03 }}
                          whileTap={{ scale: 0.96 }}
                          transition={SPRING_SNAPPY}
                        >
                          <Link
                            href="/auth/sign-in?redirectTo=%2Fdesktop"
                            className={CTA_CLASS}
                          >
                            get kompyutah
                          </Link>
                        </motion.div>
                      </>
                    )}
                  </div>
                </div>
                <motion.span
                  aria-hidden
                  style={{ scaleX: progress }}
                  className="absolute -bottom-px left-0 h-[2px] w-full origin-left bg-[linear-gradient(90deg,#0F7FFF_0%,#A2C7FF_45%,#FEEA3D_100%)]"
                />
              </header>

              <main className="flex w-full flex-1 flex-col">{children}</main>

              <SiteFooter inkMode={ink} />
            </div>
          </StickerResetProvider>
        </MotionConfig>
      </ToastContext.Provider>
    </MarketingSessionContext.Provider>
  )
}

function PublicPreviewStamp() {
  return (
    <div
      className="pointer-events-none fixed right-2 bottom-7 z-50 rotate-[-32deg]"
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
