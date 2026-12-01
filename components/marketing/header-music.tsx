"use client"

import { Music, Pause } from "lucide-react"
import { useRef, useState } from "react"

type MusicPhase = "off" | "playing" | "paused"

const VIDEO_ID = "hJ78i-6uwGM"
const PLAYER_ID = "kompyutah-music"
const TARGET_ORIGIN = "https://www.youtube-nocookie.com"

function playerSrc(origin: string) {
  const params = new URLSearchParams({
    autoplay: "1",
    loop: "1",
    playlist: VIDEO_ID,
    controls: "0",
    disablekb: "1",
    fs: "0",
    modestbranding: "1",
    playsinline: "1",
    rel: "0",
    enablejsapi: "1",
    origin,
  })
  return `${TARGET_ORIGIN}/embed/${VIDEO_ID}?${params.toString()}`
}

function post(frame: Window | null, payload: object) {
  frame?.postMessage(JSON.stringify(payload), TARGET_ORIGIN)
}

export function HeaderMusicButton() {
  const [phase, setPhase] = useState<MusicPhase>("off")
  const phaseRef = useRef<MusicPhase>("off")
  const frameRef = useRef<HTMLIFrameElement>(null)

  function command(next: MusicPhase) {
    if (next === "off") return
    post(frameRef.current?.contentWindow ?? null, {
      event: "command",
      func: next === "playing" ? "playVideo" : "pauseVideo",
      args: [],
    })
  }

  function onLoad() {
    post(frameRef.current?.contentWindow ?? null, {
      event: "listening",
      id: PLAYER_ID,
    })
    command(phaseRef.current)
  }

  function onClick() {
    const next: MusicPhase = phase === "playing" ? "paused" : "playing"
    phaseRef.current = next
    setPhase(next)
    if (phase !== "off") command(next)
  }

  const playing = phase === "playing"
  const label = playing ? "Pause music" : "Play music"

  return (
    <>
      <button
        type="button"
        className="flex size-6 items-center justify-center rounded-md text-[var(--fg-muted)] transition-colors hover:bg-[var(--bg-chrome)] hover:text-[var(--fg-ink)]"
        aria-pressed={playing}
        aria-label={label}
        title={label}
        onClick={onClick}
      >
        {playing ? (
          <Pause className="size-3.5" aria-hidden />
        ) : (
          <Music className="size-3.5" aria-hidden />
        )}
      </button>
      {phase === "off" ? null : (
        <iframe
          id={PLAYER_ID}
          ref={frameRef}
          src={playerSrc(window.location.origin)}
          title="Marketing music"
          allow="autoplay; encrypted-media"
          aria-hidden
          tabIndex={-1}
          onLoad={onLoad}
          style={{
            position: "fixed",
            width: 200,
            height: 113,
            left: -10000,
            top: 0,
            pointerEvents: "none",
          }}
        />
      )}
    </>
  )
}
