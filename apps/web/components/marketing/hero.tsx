"use client"

import { Check, Copy, RotateCcw } from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
import Image from "next/image"
import Link from "next/link"
import { useEffect, useRef, useState } from "react"

import { AgentMarks } from "@/components/marketing/agent-marks"
import { ContractAddressChip } from "@/components/marketing/contract-address-chip"
import {
  DraggableArtifact,
  type Offset,
} from "@/components/marketing/draggable-artifact"
import { useHeroSound } from "@/components/marketing/hero-sound"
import { OperatorIdMascot } from "@/components/marketing/mascot-canvas"
import {
  SPRING_GENTLE,
  SPRING_SNAPPY,
  SpringTap,
} from "@/components/marketing/motion-primitives"
import {
  useMarketingSession,
  useSketchToast,
} from "@/components/marketing/shell"
import {
  copyPromptLabel,
  runCopyPrompt,
  type CopyPromptPhase,
} from "@/lib/agent-prompt"

type ArtifactId = "mascot" | "folder" | "nametag" | "mcp" | "vnc" | "mug"

const INITIAL_POSITIONS: Record<ArtifactId, Offset> = {
  mascot: { x: 0, y: 0 },
  folder: { x: 0, y: 0 },
  nametag: { x: 0, y: 0 },
  mcp: { x: 0, y: 0 },
  vnc: { x: 0, y: 0 },
  mug: { x: 0, y: 0 },
}

const INITIAL_Z_ORDER: Record<ArtifactId, number> = {
  mascot: 20,
  folder: 21,
  nametag: 22,
  mcp: 20,
  vnc: 21,
  mug: 22,
}

const HERO_VIDEO_ID = "NjOtI-vY_6k"
const PLAYER_ORIGIN = "https://www.youtube-nocookie.com"

function heroSrc() {
  const params = new URLSearchParams({
    autoplay: "1",
    mute: "1",
    controls: "0",
    loop: "1",
    playlist: HERO_VIDEO_ID,
    playsinline: "1",
    rel: "0",
    modestbranding: "1",
    disablekb: "1",
    fs: "0",
    iv_load_policy: "3",
    enablejsapi: "1",
    origin: window.location.origin,
  })
  return `${PLAYER_ORIGIN}/embed/${HERO_VIDEO_ID}?${params.toString()}`
}

function postPlayer(frame: Window | null, payload: object) {
  frame?.postMessage(JSON.stringify(payload), PLAYER_ORIGIN)
}

const HERO_VOLUME = 30

function playerState(data: { event?: string; info?: unknown }) {
  if (data.event === "onStateChange" && typeof data.info === "number") {
    return data.info
  }
  if (
    data.info &&
    typeof data.info === "object" &&
    "playerState" in data.info &&
    typeof data.info.playerState === "number"
  ) {
    return data.info.playerState
  }
  return undefined
}

function HeroBackdrop() {
  const { muted, setMuted } = useHeroSound()
  const wantSound = useRef(true)
  const soundAttempt = useRef(0)
  const lastReplay = useRef(0)
  const frameRef = useRef<HTMLIFrameElement>(null)
  const [play, setPlay] = useState(false)
  const [shown, setShown] = useState(false)

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)")
    const update = () => setPlay(!media.matches)
    update()
    media.addEventListener("change", update)
    return () => media.removeEventListener("change", update)
  }, [])

  function command(func: string, args: unknown[] = []) {
    postPlayer(frameRef.current?.contentWindow ?? null, {
      event: "command",
      func,
      args,
    })
  }

  function applySound() {
    if (wantSound.current) {
      command("setVolume", [HERO_VOLUME])
      command("unMute")
      return
    }
    command("mute")
  }

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.source !== frameRef.current?.contentWindow) return
      if (event.origin !== PLAYER_ORIGIN) return
      let data: { event?: string; info?: unknown } | null = null
      if (typeof event.data === "string") {
        try {
          data = JSON.parse(event.data) as { event?: string; info?: unknown }
        } catch {
          return
        }
      } else if (event.data && typeof event.data === "object") {
        data = event.data as { event?: string; info?: unknown }
      }
      if (!data) return

      const reported =
        data.info &&
        typeof data.info === "object" &&
        "muted" in data.info &&
        typeof data.info.muted === "boolean"
          ? data.info.muted
          : undefined
      if (reported === false && wantSound.current) setMuted(false)
      if (reported === true && !wantSound.current) setMuted(true)

      const state = playerState(data)
      const attempted = soundAttempt.current
      if (
        (state === 2 || state === 3) &&
        attempted > 0 &&
        Date.now() - attempted < 2000
      ) {
        soundAttempt.current = -1
        wantSound.current = false
        setMuted(true)
        command("mute")
        command("playVideo")
        return
      }
      if (state === 0 && Date.now() - lastReplay.current > 2000) {
        lastReplay.current = Date.now()
        command("seekTo", [0, true])
        command("playVideo")
      }
      if (state === 1) {
        setShown(true)
        if (wantSound.current && soundAttempt.current === 0) {
          soundAttempt.current = Date.now()
          applySound()
        }
      }
    }

    window.addEventListener("message", onMessage)
    return () => window.removeEventListener("message", onMessage)
  }, [setMuted])

  const previousMuted = useRef(muted)
  useEffect(() => {
    if (previousMuted.current === muted) return
    previousMuted.current = muted
    const nextWant = !muted
    if (wantSound.current === nextWant) return
    wantSound.current = nextWant
    soundAttempt.current = -1
    applySound()
  }, [muted])

  function onLoad() {
    postPlayer(frameRef.current?.contentWindow ?? null, {
      event: "listening",
      id: "kompyutah-hero",
    })
    command("addEventListener", ["onStateChange"])
  }

  if (!play) return null

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden [clip-path:inset(0)]"
      aria-hidden
    >
      <iframe
        id="kompyutah-hero"
        ref={frameRef}
        title="Hero background"
        src={heroSrc()}
        tabIndex={-1}
        allow="autoplay; encrypted-media"
        onLoad={onLoad}
        className={`pointer-events-none absolute border-0 ${shown ? "opacity-100" : "opacity-0"}`}
        style={{ width: "160%", height: "160%", left: "-30%", top: "-30%" }}
      />
      {shown ? (
        <div className="absolute inset-0 bg-[var(--bg-paper)]/45" />
      ) : null}
    </div>
  )
}

export function Hero({
  snippet,
  endpoint,
  prompt,
}: {
  snippet: string
  endpoint: string
  prompt: string
}) {
  const [copied, setCopied] = useState(false)
  const [promptPhase, setPromptPhase] = useState<CopyPromptPhase>("idle")
  const promptReset = useRef<number | null>(null)
  const [positions, setPositions] =
    useState<Record<ArtifactId, Offset>>(INITIAL_POSITIONS)
  const [zOrder, setZOrder] =
    useState<Record<ArtifactId, number>>(INITIAL_Z_ORDER)
  const topZRef = useRef(25)
  const toast = useSketchToast()
  const { isSignedIn } = useMarketingSession()

  const hasMoved = Object.values(positions).some(
    (offset) => offset.x !== 0 || offset.y !== 0
  )

  function handleMove(id: string, next: Offset) {
    setPositions((prev) => ({
      ...prev,
      [id]: next,
    }))
  }

  function handleBringToFront(id: string) {
    topZRef.current += 1
    const nextZ = topZRef.current
    setZOrder((prev) => ({ ...prev, [id]: nextZ }))
  }

  function resetLayout() {
    setPositions(INITIAL_POSITIONS)
    setZOrder(INITIAL_Z_ORDER)
    topZRef.current = 25
  }

  async function copyAgentPrompt() {
    if (promptReset.current) window.clearTimeout(promptReset.current)
    const phase = await runCopyPrompt({
      prompt,
      writeText: async (value) => {
        if (!navigator.clipboard?.writeText) {
          throw new Error("clipboard unavailable")
        }
        await navigator.clipboard.writeText(value)
      },
      setPhase: setPromptPhase,
      schedule: (reset, delayMs) => {
        promptReset.current = window.setTimeout(reset, delayMs)
      },
    })
    if (phase === "failed") {
      toast("copy failed", "the browser blocked the clipboard.")
    }
  }

  async function copyMcpConfig() {
    try {
      await navigator.clipboard.writeText(snippet)
      setCopied(true)
      toast("Cursor mcp.json copied", "See /docs for other clients.")
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      toast("Copy manually", endpoint)
    }
  }

  return (
    <section className="relative overflow-x-clip pt-10 pb-8 lg:pt-14 lg:pb-10">
      <HeroBackdrop />
      <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6">
        {/* Desktop perimeter collage artifacts (Heyclicky-inspired draggable spatial stage) */}
        <div className="pointer-events-none relative lg:min-h-[480px]">
          {/* 1. Top-Left: Soyacomu-inspired interactive ID photo mascot */}
          <DraggableArtifact
            id="mascot"
            position={positions.mascot}
            zIndex={zOrder.mascot}
            restRotate={-2}
            entranceDelay={0.12}
            onMove={handleMove}
            onBringToFront={handleBringToFront}
            className="hidden lg:absolute lg:top-0 lg:left-0 lg:block"
          >
            <div className="relative">
              <OperatorIdMascot />
              <div
                aria-hidden="true"
                className="font-note mt-1.5 flex items-center gap-1 pl-2 text-base text-[var(--accent-crimson)]"
              >
                <span>click portrait to doodle</span>
                <svg
                  viewBox="0 0 36 22"
                  className="h-4 w-7 fill-none stroke-current"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M2 16 C12 18, 22 12, 29 4" />
                  <path d="M22 4 L30 3 L29 11" />
                </svg>
              </div>
            </div>
          </DraggableArtifact>

          {/* 2. Lower-Left: Die-cut folder sticker */}
          <DraggableArtifact
            id="folder"
            position={positions.folder}
            zIndex={zOrder.folder}
            restRotate={2}
            entranceDelay={0.22}
            onMove={handleMove}
            onBringToFront={handleBringToFront}
            className="hidden lg:absolute lg:bottom-0 lg:left-6 lg:block"
          >
            <div className="flex flex-col items-center">
              <Image
                src="/art/folder-memory.jpg"
                alt="Persistent agent memory folder sticker"
                width={104}
                height={104}
                draggable={false}
                className="sticker-blend h-[104px] w-[104px] object-contain"
              />
              <span className="font-mono mt-1 text-[11px] text-[var(--fg-muted)]">
                agent-memory/
              </span>
            </div>
          </DraggableArtifact>

          {/* 3. Mid-Left: Kaomoji + HELLO nametag sticker */}
          <DraggableArtifact
            id="nametag"
            position={positions.nametag}
            zIndex={zOrder.nametag}
            restRotate={-3}
            entranceDelay={0.32}
            onMove={handleMove}
            onBringToFront={handleBringToFront}
            className="hidden lg:absolute lg:bottom-10 lg:left-[162px] lg:block"
          >
            <div className="flex flex-col items-start gap-2.5">
              <span
                aria-hidden="true"
                className="font-mono text-xs text-[var(--fg-muted)]"
              >
                ^ ω ^
              </span>
              <div className="overflow-hidden rounded-md border border-[var(--border-subtle)] bg-white shadow-sm">
                <div className="bg-[var(--accent-crimson)] px-2.5 py-0.5 text-center text-[8px] font-bold tracking-widest text-white uppercase">
                  hello · my name is
                </div>
                <div className="font-note px-3 py-1 text-center text-lg leading-tight font-bold text-[#161B22]">
                  kompyutah
                </div>
              </div>
            </div>
          </DraggableArtifact>

          {/* 4. Top-Right: Clean mini MCP config window */}
          <DraggableArtifact
            id="mcp"
            position={positions.mcp}
            zIndex={zOrder.mcp}
            restRotate={1.5}
            entranceDelay={0.16}
            onMove={handleMove}
            onBringToFront={handleBringToFront}
            className="hidden lg:absolute lg:top-0 lg:right-0 lg:block lg:w-[312px]"
          >
            <div className="os-window overflow-hidden">
              <div className="os-titlebar flex items-center justify-between px-3 py-1.5">
                <div className="flex items-center gap-1">
                  <span className="size-2 rounded-full bg-[#ff5f57]" />
                  <span className="size-2 rounded-full bg-[#febc2e]" />
                  <span className="size-2 rounded-full bg-[#28c840]" />
                </div>
                <span className="font-mono text-[10px] text-[var(--fg-muted)]">
                  Cursor mcp.json
                </span>
                <button
                  type="button"
                  data-no-drag
                  onClick={copyMcpConfig}
                  className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] text-[var(--fg-muted)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--fg-ink)]"
                >
                  {copied ? (
                    <Check className="size-2.5 text-[#28c840]" aria-hidden />
                  ) : (
                    <Copy className="size-2.5" aria-hidden />
                  )}
                  <span>{copied ? "copied" : "copy"}</span>
                </button>
              </div>
              <pre className="overflow-x-hidden p-3 font-mono text-[10px] leading-relaxed text-[var(--fg-ink)]">
                <code>{snippet}</code>
              </pre>
            </div>
          </DraggableArtifact>

          {/* 5. Lower-Right: display-99.vnc vignette window */}
          <DraggableArtifact
            id="vnc"
            position={positions.vnc}
            zIndex={zOrder.vnc}
            restRotate={-2}
            entranceDelay={0.28}
            onMove={handleMove}
            onBringToFront={handleBringToFront}
            className="hidden lg:absolute lg:right-0 lg:bottom-1 lg:block"
          >
            <div className="os-window w-[220px] overflow-hidden">
              <div className="os-titlebar flex items-center justify-between px-2.5 py-1.5">
                <div className="flex items-center gap-1">
                  <span className="size-2 rounded-full bg-[#ff5f57]" />
                  <span className="size-2 rounded-full bg-[#febc2e]" />
                  <span className="size-2 rounded-full bg-[#28c840]" />
                </div>
                <span className="font-mono text-[10px] text-[var(--fg-muted)]">
                  display-99.vnc
                </span>
              </div>
              <div className="bg-[#FAF9F5] p-1">
                <Image
                  src="/art/operator-desk.jpg"
                  alt="Cloud desktop operator sitting at desk"
                  width={220}
                  height={165}
                  priority
                  draggable={false}
                  className="h-auto w-full rounded-[6px] object-cover"
                />
              </div>
            </div>
          </DraggableArtifact>

          {/* 6. Mid-Right: Kaomoji + midnight mug sticker */}
          <DraggableArtifact
            id="mug"
            position={positions.mug}
            zIndex={zOrder.mug}
            restRotate={6}
            entranceDelay={0.38}
            onMove={handleMove}
            onBringToFront={handleBringToFront}
            className="hidden lg:absolute lg:right-[242px] lg:bottom-10 lg:block"
          >
            <div className="flex flex-col items-end gap-2">
              <span
                aria-hidden="true"
                className="font-mono text-xs text-[var(--fg-muted)]"
              >
                ( -_- )
              </span>
              <Image
                src="/art/midnight-mug.jpg"
                alt="Ceramic coffee mug sticker"
                width={84}
                height={84}
                draggable={false}
                className="sticker-blend h-[84px] w-[84px] object-contain"
              />
            </div>
          </DraggableArtifact>

          {/* Uncluttered Center Stage */}
          <div className="pointer-events-auto relative z-10 mx-auto flex max-w-xl flex-col items-center pt-6 pb-8 text-center lg:pt-24 lg:pb-12">
            <motion.h1
              initial={{ opacity: 0, y: 16, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={SPRING_GENTLE}
              className="text-5xl font-semibold tracking-[-0.045em] text-[var(--fg-ink)] sm:text-7xl"
            >
              kompyutah
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...SPRING_GENTLE, delay: 0.06 }}
              className="mt-3 text-base text-[var(--fg-muted)] sm:text-lg"
            >
              a persistent cloud desktop for your ai agent
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...SPRING_GENTLE, delay: 0.12 }}
              className="mt-7 flex flex-col items-center gap-4"
            >
              <div className="flex flex-wrap items-center justify-center gap-3">
                <SpringTap>
                  <Link
                    href={
                      isSignedIn
                        ? "/desktop"
                        : "/auth/sign-in?redirectTo=%2Fdesktop"
                    }
                    className="btn-aqua inline-flex items-center gap-2 px-6 py-2.5 text-sm font-medium"
                  >
                    <span>open your desktop</span>
                  </Link>
                </SpringTap>
                <motion.button
                  type="button"
                  onClick={() => void copyAgentPrompt()}
                  aria-live="polite"
                  whileHover={{ y: -1.5, scale: 1.02 }}
                  whileTap={{ scale: 0.96, y: 1 }}
                  transition={SPRING_SNAPPY}
                  className="btn-paper inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium"
                >
                  <span className="inline-grid size-3.5 shrink-0" aria-hidden>
                    <Check
                      className={`col-start-1 row-start-1 size-3.5 ${promptPhase === "copied" ? "" : "invisible"}`}
                    />
                    <Copy
                      className={`col-start-1 row-start-1 size-3.5 ${promptPhase === "copied" ? "invisible" : ""}`}
                    />
                  </span>
                  <span className="inline-grid">
                    {(["idle", "copied", "failed"] as const).map((phase) => {
                      const active = phase === promptPhase
                      return (
                        <span
                          key={phase}
                          className={`col-start-1 row-start-1 ${active ? "" : "invisible"}`}
                          aria-hidden={active ? undefined : true}
                        >
                          {copyPromptLabel(phase)}
                        </span>
                      )
                    })}
                  </span>
                </motion.button>
                <SpringTap>
                  <Link
                    href="/docs"
                    className="btn-paper inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium"
                  >
                    <span>read the docs</span>
                  </Link>
                </SpringTap>
              </div>
              <div className="flex max-w-full flex-wrap items-center justify-center gap-x-3 gap-y-2">
                <ContractAddressChip />
                <Link
                  href="/links"
                  className="font-mono text-[11px] text-[var(--accent-cobalt)] underline decoration-[var(--border-strong)] underline-offset-4 hover:opacity-80"
                >
                  official links
                </Link>
              </div>
              <p className="max-w-sm text-balance font-mono text-[11px] leading-relaxed text-[var(--fg-muted)]">
                free to try · no card needed · live vnc in the browser
              </p>
            </motion.div>

            <AnimatePresence mode="wait">
              {hasMoved ? (
                <motion.button
                  key="reset-layout"
                  type="button"
                  onClick={resetLayout}
                  initial={{ opacity: 0, y: 6, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.94 }}
                  whileHover={{ y: -1, scale: 1.03 }}
                  whileTap={{ scale: 0.95 }}
                  transition={SPRING_SNAPPY}
                  className="btn-paper mt-2.5 hidden items-center gap-1.5 px-3 py-1 font-mono text-[11px] lg:inline-flex"
                >
                  <RotateCcw className="size-3" aria-hidden />
                  <span>reset layout</span>
                </motion.button>
              ) : (
                <motion.span
                  key="drag-hint"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ ...SPRING_GENTLE, delay: 0.24 }}
                  className="font-note mt-2 hidden text-base text-[var(--accent-pen)] lg:inline-block"
                >
                  psst — drag the windows &amp; stickers around
                </motion.span>
              )}
            </AnimatePresence>
          </div>
        </div>

        <AgentMarks />

        {/* Mobile / tablet compact artifact peek strip */}
        <div className="mt-2 flex items-center justify-center gap-4 lg:hidden">
          <div className="-rotate-2">
            <OperatorIdMascot compact />
          </div>
          <div className="flex flex-col items-center gap-2">
            <Image
              src="/art/folder-memory.jpg"
              alt="Persistent agent memory folder sticker"
              width={86}
              height={86}
              draggable={false}
              className="sticker-blend h-[86px] w-[86px] rotate-3 object-contain"
            />
            <span className="font-mono text-[10px] text-[var(--fg-muted)]">
              agent-memory/
            </span>
          </div>
          <div className="hidden flex-col items-center gap-2 sm:flex">
            <Image
              src="/art/midnight-mug.jpg"
              alt="Ceramic coffee mug sticker"
              width={78}
              height={78}
              draggable={false}
              className="sticker-blend h-[78px] w-[78px] -rotate-6 object-contain"
            />
            <span className="font-mono text-[10px] text-[var(--fg-muted)]">
              ( -_- )
            </span>
          </div>
        </div>
      </div>
    </section>
  )
}
