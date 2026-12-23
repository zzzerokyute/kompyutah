"use client"

import {
  memo,
  useEffect,
  useRef,
  useState,
  type ReactEventHandler,
  type RefObject,
} from "react"

import {
  DISPLAY_WAIT_MS,
  displayAnswered,
  displayIsProbeable,
  waitForDisplay,
} from "@/lib/desktop-display"

type Phase = "waiting" | "ready" | "unreachable"

// Loads that came back as something other than noVNC's page (the proxy's 502 JSON)
// before the frame gives up and shows the error.
const MAX_BAD_LOADS = 3

type VncFrameProps = {
  src: string
  frameRef: RefObject<HTMLIFrameElement | null>
  className: string
  boxClassName: string
  /** Runs after each load that came back as the noVNC page or could not be read. */
  onLoad?: ReactEventHandler<HTMLIFrameElement>
}

/**
 * The desktop's noVNC frame. It is set only once the display answers through the
 * app's VNC proxy, and shows a connecting state until then. After a bounded wait
 * it shows an error with a retry button instead of a 502 body.
 */
export const VncFrame = memo(function VncFrame({
  src,
  frameRef,
  className,
  boxClassName,
  onLoad,
}: VncFrameProps) {
  const [round, setRound] = useState(0)
  const [result, setResult] = useState<{ key: string; phase: Phase } | null>(
    null
  )
  const badLoads = useRef(0)
  const key = `${round}:${src}`
  const phase: Phase = result?.key === key ? result.phase : "waiting"

  useEffect(() => {
    let cancelled = false
    const probeable = displayIsProbeable(src, window.location.origin)
    const settle = async (): Promise<void> => {
      const outcome = probeable
        ? await waitForDisplay({
            probe: async () => {
              const response = await fetch(src, {
                cache: "no-store",
                credentials: "same-origin",
              })
              void response.body?.cancel().catch(() => {})
              return displayAnswered(
                response.status,
                response.headers.get("content-type")
              )
            },
            sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
            now: () => Date.now(),
            cancelled: () => cancelled,
          })
        : "ready"
      if (outcome !== "cancelled" && !cancelled) {
        setResult({ key, phase: outcome })
      }
    }
    void settle()
    return () => {
      cancelled = true
    }
  }, [src, key])

  function retry() {
    badLoads.current = 0
    setRound((value) => value + 1)
  }

  // The display can answer the probe and still fail the frame's own load a moment
  // later. Same-origin frames can be read: anything but an HTML page means wait again.
  function checkLoad(): boolean {
    let html = true
    try {
      const doc = frameRef.current?.contentDocument
      html = !doc || doc.contentType === "text/html"
    } catch {
      html = true
    }
    if (html) {
      badLoads.current = 0
      return true
    }
    badLoads.current += 1
    if (badLoads.current >= MAX_BAD_LOADS) {
      setResult({ key, phase: "unreachable" })
      return false
    }
    setRound((value) => value + 1)
    return false
  }

  if (phase === "ready") {
    return (
      <iframe
        ref={frameRef}
        src={src}
        title="Kompyutah Cloud Desktop"
        data-testid="vnc-frame"
        allow="clipboard-read; clipboard-write"
        className={className}
        onLoad={(event) => {
          if (checkLoad()) onLoad?.(event)
        }}
      />
    )
  }

  if (phase === "unreachable") {
    // z-20 keeps retry above the console's read-only overlay (z-10), which covers
    // the frame while the viewer is only watching.
    return (
      <div
        role="alert"
        data-testid="desktop-display-unreachable"
        className={`${boxClassName} halftone-bg relative z-20 flex flex-col items-center justify-center bg-[var(--bg-paper)]/85 px-6 text-center`}
      >
        <div className="os-window flex max-w-sm flex-col items-center gap-3 p-5">
          <p className="text-sm font-medium text-[var(--fg-ink)]">
            the desktop display is not answering
          </p>
          <p className="text-xs leading-relaxed text-[var(--fg-muted)]">
            the desktop is running, but its screen did not come up within{" "}
            {Math.round(DISPLAY_WAIT_MS / 1000)} seconds.
          </p>
          <button
            type="button"
            onClick={retry}
            data-testid="desktop-display-retry"
            className="btn-paper px-3.5 py-1.5 font-mono text-[11px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-cobalt)]"
          >
            retry display
          </button>
        </div>
      </div>
    )
  }

  return (
    <div
      role="status"
      data-testid="desktop-display-connecting"
      className={`${boxClassName} halftone-bg flex items-center justify-center bg-[var(--bg-paper)]/85 px-6 text-center`}
    >
      <div className="os-window px-5 py-3">
        <p className="animate-pulse font-mono text-xs text-[var(--fg-muted)]">
          connecting to the desktop display…
        </p>
      </div>
    </div>
  )
})
