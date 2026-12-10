"use client"

import { Check, Copy, Play, RotateCcw } from "lucide-react"
import Image from "next/image"
import Link from "next/link"
import { useEffect, useRef, useState } from "react"

import { AgentMarks } from "@/components/marketing/agent-marks"
import {
  DraggableArtifact,
  type Offset,
} from "@/components/marketing/draggable-artifact"
import { useHeroSound } from "@/components/marketing/hero-sound"
import { OperatorIdMascot } from "@/components/marketing/mascot-canvas"
import {
  requestSandboxTask,
  useMarketingSession,
  useSketchToast,
} from "@/components/marketing/shell"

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

export const TOKEN_CONTRACT_ADDRESS =
  "0x11582724a2ff273b156a88e349b453c6c4288ab4"

function shortContractAddress(address: string) {
  return `${address.slice(0, 6)}…${address.slice(-5)}`
}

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
}: {
  snippet: string
  endpoint: string
}) {
  const [copied, setCopied] = useState(false)
  const [addressCopied, setAddressCopied] = useState(false)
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

  async function copyContractAddress() {
    try {
      await navigator.clipboard.writeText(TOKEN_CONTRACT_ADDRESS)
      setAddressCopied(true)
      window.setTimeout(() => setAddressCopied(false), 2000)
    } catch {
      toast("Copy manually", TOKEN_CONTRACT_ADDRESS)
    }
  }

  async function copyMcpConfig() {
    try {
      await navigator.clipboard.writeText(snippet)
      setCopied(true)
      toast(
        "MCP config copied",
        "Paste into Claude Desktop, Cursor, or any MCP client."
      )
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
                  mcp.json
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
            <h1 className="text-5xl font-semibold tracking-[-0.045em] text-[var(--fg-ink)] sm:text-7xl">
              kompyutah
            </h1>

            <p className="mt-3 text-base text-[var(--fg-muted)] sm:text-lg">
              a persistent cloud desktop for your ai agent
            </p>

            <div className="mt-7 flex flex-col items-center gap-4">
              <div className="flex flex-wrap items-center justify-center gap-3">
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
                <button
                  type="button"
                  onClick={() => requestSandboxTask("Research & save notes")}
                  className="btn-paper inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium"
                >
                  <Play className="size-3.5" aria-hidden />
                  <span>watch it work</span>
                </button>
                <Link
                  href="/docs"
                  className="btn-paper inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium"
                >
                  <span>install mcp</span>
                </Link>
              </div>
              <div className="inline-flex max-w-full items-stretch overflow-hidden rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-[inset_0_1px_0_rgba(255,255,255,0.65),0_2px_5px_rgba(22,27,34,0.07)]">
                <button
                  type="button"
                  onClick={copyContractAddress}
                  className="inline-flex min-w-0 cursor-pointer items-center gap-2 px-3 py-1.5"
                  aria-label="Copy contract address"
                >
                  <span className="shrink-0 text-[10px] font-semibold tracking-widest text-[var(--fg-muted)] uppercase">
                    CA
                  </span>
                  <span className="font-mono text-[11px] whitespace-nowrap text-[var(--fg-ink)] sm:hidden">
                    {shortContractAddress(TOKEN_CONTRACT_ADDRESS)}
                  </span>
                  <span className="hidden font-mono text-[11px] whitespace-nowrap text-[var(--fg-ink)] sm:inline">
                    {TOKEN_CONTRACT_ADDRESS}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={copyContractAddress}
                  aria-label={
                    addressCopied ? "Copied" : "Copy contract address"
                  }
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 border-l border-[var(--border-subtle)] px-2.5 font-mono text-[11px] text-[var(--fg-muted)] transition-colors hover:bg-[var(--bg-chrome)] hover:text-[var(--fg-ink)]"
                >
                  {addressCopied ? (
                    <Check className="size-3 text-[#28c840]" aria-hidden />
                  ) : (
                    <Copy className="size-3" aria-hidden />
                  )}
                  <span>{addressCopied ? "Copied" : "Copy"}</span>
                </button>
              </div>
              <p className="max-w-sm text-balance font-mono text-[11px] leading-relaxed text-[var(--fg-muted)]">
                free to try · no card needed · live vnc in the browser
              </p>
            </div>

            {hasMoved ? (
              <button
                type="button"
                onClick={resetLayout}
                className="btn-paper mt-2.5 hidden items-center gap-1.5 px-3 py-1 font-mono text-[11px] lg:inline-flex"
              >
                <RotateCcw className="size-3" aria-hidden />
                <span>reset layout</span>
              </button>
            ) : (
              <span className="font-note mt-2 hidden text-base text-[var(--accent-pen)] lg:inline-block">
                psst — drag the windows &amp; stickers around
              </span>
            )}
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
