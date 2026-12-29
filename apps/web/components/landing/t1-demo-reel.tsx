"use client"

import { Maximize, Pause, Play, Volume2, VolumeX } from "lucide-react"
import { motion, useInView, useReducedMotion } from "motion/react"
import { useEffect, useRef, useState } from "react"

import { Reveal, SPRING_SNAPPY } from "@/components/marketing/motion-primitives"
import {
  ChromeStar,
  FloatDeco,
  Orbit,
  PixelSticker,
  SectionHead,
  Stamp,
  Tape,
} from "@/components/landing/section-bits"

function formatTime(value: number) {
  if (!Number.isFinite(value) || value < 0) return "00:00"
  const minutes = Math.floor(value / 60)
  const seconds = Math.floor(value % 60)
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
}

export function DemoReelSection() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const userPaused = useRef(false)
  const inView = useInView(frameRef, { amount: 0.35 })
  const reduceMotion = useReducedMotion()

  const [playing, setPlaying] = useState(false)
  const [muted, setMuted] = useState(true)
  const [duration, setDuration] = useState(0)
  const [currentTime, setCurrentTime] = useState(0)

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    if (inView && !userPaused.current && !reduceMotion) {
      video.play().catch(() => {})
    } else {
      video.pause()
    }
  }, [inView, reduceMotion])

  function togglePlay() {
    const video = videoRef.current
    if (!video) return
    if (video.paused) {
      userPaused.current = false
      video.play().catch(() => {})
    } else {
      userPaused.current = true
      video.pause()
    }
  }

  function toggleMute() {
    const video = videoRef.current
    if (!video) return
    video.muted = !video.muted
    setMuted(video.muted)
  }

  function seek(value: number) {
    const video = videoRef.current
    if (!video) return
    video.currentTime = value
    setCurrentTime(value)
  }

  function openFullscreen() {
    const node = frameRef.current
    if (!node) return
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {})
    } else {
      void node.requestFullscreen?.().catch(() => {})
    }
  }

  const progress = duration > 0 ? (currentTime / duration) * 100 : 0

  return (
    <section
      id="demo"
      className="relative overflow-hidden bg-k-surface landing-section"
    >
      <div className="landing-container relative">
        <SectionHead
          pill="♪ DEMO ♪"
          pillClass="border-k-highlight bg-k-highlight text-black/60"
          title="one prompt, then it just goes"
          sub="a real run recorded on a cloud desktop: type the task once, watch the browser move on its own, and come back to a finished page."
          metaA="REC 01 · LIVE VIDEO · 1080P"
          metaB="no install · runs in the tab ♪"
        />

        <Reveal delay={0.1} className="landing-head-gap relative">
          <FloatDeco className="top-8 -left-4 hidden md:block" duration={7}>
            <Stamp label="★ LIVE" color="#FF5F57" className="-rotate-4" />
          </FloatDeco>
          <FloatDeco
            className="top-1/2 -right-5 hidden lg:block"
            delay={1.2}
            duration={8}
          >
            <ChromeStar size={22} className="rotate-12" />
          </FloatDeco>
          <FloatDeco
            className="-bottom-4 left-6 hidden md:block"
            delay={0.6}
            duration={6}
          >
            <Orbit color="var(--k-orange)" />
          </FloatDeco>
          <FloatDeco
            className="top-6 -right-3 hidden md:block"
            delay={0.4}
            duration={7}
          >
            <PixelSticker kind="hourglass" className="rotate-[5deg]" />
          </FloatDeco>
          <Tape
            className="top-10 -left-2 -rotate-[7deg]"
            color="var(--k-aqua-mid)"
          />
          <ChromeStar
            size={24}
            className="absolute top-24 left-2 hidden lg:block"
          />

          <motion.div
            whileHover={{ y: -4 }}
            transition={SPRING_SNAPPY}
            className="relative mx-auto max-w-[1296px] rounded-2xl bg-[#14161a] p-2 shadow-[0_24px_60px_-20px_#00000045] ring-1 ring-k-border"
          >
            <div className="flex items-center justify-between gap-3 rounded-t-[10px] border-b border-white/10 bg-[#1d2026] px-3 py-2 md:px-4">
              <div className="flex items-center gap-2">
                <span className="flex items-center gap-1">
                  <span className="block size-2 rounded-full bg-[#FF5F57]" />
                  <span className="block size-2 rounded-full bg-[#FEBC2E]" />
                  <span className="block size-2 rounded-full bg-[#28C840]" />
                </span>
                <span className="ml-1 font-mono text-[10px] font-medium tracking-[-0.3px] whitespace-nowrap text-white/55 md:text-[11px]">
                  opencode — cloud desktop
                </span>
              </div>
              <span className="flex h-6 items-center gap-1.5 rounded-full bg-k-highlight px-2.5 font-mono text-[10px] font-medium tracking-[-0.3px] whitespace-nowrap text-black shadow-[0_2px_2px_#0000001F]">
                <span
                  className={`block size-1.5 rounded-full bg-[#FF5F57] ${
                    playing ? "animate-pulse" : ""
                  }`}
                />
                {playing ? "rec" : "paused"}
              </span>
            </div>

            <div className="rounded-b-[10px] bg-[#14161a]">
              <div
                ref={frameRef}
                className="group relative overflow-hidden bg-black"
              >
                <video
                  ref={videoRef}
                  src="/demo.mp4"
                  poster="/assets/landing/demo-reel.jpeg"
                  muted={muted}
                  loop
                  playsInline
                  preload="metadata"
                  onPlay={() => setPlaying(true)}
                  onPause={() => setPlaying(false)}
                  onLoadedMetadata={(event) => {
                    const video = event.currentTarget
                    setDuration(video.duration || 0)
                    setMuted(video.muted)
                  }}
                  onTimeUpdate={(event) =>
                    setCurrentTime(event.currentTarget.currentTime)
                  }
                  onClick={togglePlay}
                  className="aspect-video w-full cursor-pointer object-cover"
                />

                <span className="pointer-events-none absolute inset-2.5 rounded-lg border border-k-deep-blue/60 md:inset-4" />

                {!playing ? (
                  <motion.button
                    type="button"
                    onClick={togglePlay}
                    initial={{ opacity: 0, scale: 0.85 }}
                    animate={{ opacity: 1, scale: 1 }}
                    whileHover={{ scale: 1.08 }}
                    whileTap={{ scale: 0.94 }}
                    transition={SPRING_SNAPPY}
                    aria-label="Play demo video"
                    className="absolute top-1/2 left-1/2 flex size-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[#181818]/80 text-white shadow-[0_10px_30px_#00000059] ring-1 ring-white/60 backdrop-blur-sm"
                  >
                    <Play className="ml-0.5 size-6 fill-white" aria-hidden />
                  </motion.button>
                ) : null}

                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent px-3 pt-10 pb-3 md:px-4">
                  <div className="pointer-events-auto flex flex-wrap items-center gap-x-3 gap-y-2">
                    <motion.button
                      type="button"
                      onClick={togglePlay}
                      whileHover={{ scale: 1.04 }}
                      whileTap={{ scale: 0.95 }}
                      transition={SPRING_SNAPPY}
                      className="flex h-7 shrink-0 items-center gap-1.5 rounded-full bg-[#181818]/90 px-3 font-mono text-[10px] whitespace-nowrap text-white ring-1 ring-white/50 backdrop-blur-sm"
                    >
                      {playing ? (
                        <Pause className="size-3 fill-white" aria-hidden />
                      ) : (
                        <Play className="size-3 fill-white" aria-hidden />
                      )}
                      {playing ? "pause" : "play"}
                      {duration > 0 ? ` · ${formatTime(duration)}` : ""}
                    </motion.button>

                    <div className="flex min-w-[140px] flex-1 items-center gap-2">
                      <span className="hidden font-mono text-[10px] whitespace-nowrap text-white/70 sm:inline">
                        {formatTime(currentTime)}
                      </span>
                      <div className="relative flex h-4 flex-1 items-center">
                        <span className="absolute inset-x-0 h-1 rounded-full bg-white/25" />
                        <motion.span
                          className="absolute left-0 h-1 rounded-full bg-k-highlight"
                          style={{ width: `${progress}%` }}
                        />
                        <input
                          type="range"
                          min={0}
                          max={duration || 0}
                          step={0.01}
                          value={currentTime}
                          onChange={(event) => seek(Number(event.target.value))}
                          aria-label="Seek demo video"
                          className="relative z-10 h-4 w-full cursor-pointer opacity-0"
                        />
                      </div>
                      <span className="hidden font-mono text-[10px] whitespace-nowrap text-white/70 sm:inline">
                        {formatTime(duration)}
                      </span>
                    </div>

                    <motion.button
                      type="button"
                      onClick={toggleMute}
                      whileHover={{ scale: 1.08 }}
                      whileTap={{ scale: 0.92 }}
                      transition={SPRING_SNAPPY}
                      aria-label={
                        muted ? "Unmute demo video" : "Mute demo video"
                      }
                      className="flex size-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-white ring-1 ring-white/30 backdrop-blur-sm transition-colors hover:bg-white/20"
                    >
                      {muted ? (
                        <VolumeX className="size-3.5" aria-hidden />
                      ) : (
                        <Volume2 className="size-3.5" aria-hidden />
                      )}
                    </motion.button>
                    <motion.button
                      type="button"
                      onClick={openFullscreen}
                      whileHover={{ scale: 1.08 }}
                      whileTap={{ scale: 0.92 }}
                      transition={SPRING_SNAPPY}
                      aria-label="Toggle fullscreen"
                      className="flex size-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-white ring-1 ring-white/30 backdrop-blur-sm transition-colors hover:bg-white/20"
                    >
                      <Maximize className="size-3.5" aria-hidden />
                    </motion.button>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-1.5 border-t border-white/10 px-3 py-2.5 font-mono text-[10px] leading-normal text-white/55 sm:flex-row sm:items-center sm:justify-between md:px-5">
                <span className="break-all">
                  demo.mp4 · opencode × kompyutah · recorded on the vm
                </span>
                <span className="shrink-0 text-[var(--k-sky-mid)]">
                  0 installs · 1 mcp url ♪
                </span>
              </div>
            </div>
          </motion.div>
        </Reveal>
      </div>
    </section>
  )
}
