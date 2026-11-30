"use client"

import { Check, Play } from "lucide-react"
import { useState } from "react"

import { CharcoalMascot } from "@/components/marketing/mascot-canvas"
import { requestSandboxTask } from "@/components/marketing/shell"

const quotes = [
  `"i haven't slept since 2024... let the cloud VM run the selenium script."`,
  `"2027 will be my year fr... once my agents stop hallucinating CSS."`,
  `"why run the agent on my laptop when the desktop is already there?"`,
  `"status: caffeinated. DISPLAY=:99 is humming nicely."`,
]

export function Hero() {
  const [quote, setQuote] = useState(0)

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
              A persistent cloud desktop for each person. An agent drives it
              through{" "}
              <span className="underline decoration-wavy">
                one MCP endpoint
              </span>
              , and you watch the same session in the browser over VNC. Files,
              logins, and working memory stay on that machine.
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
              className="sketch-box hover-wobble group relative z-20 mb-2 max-w-xs cursor-pointer px-5 py-3 text-center sm:max-w-sm"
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
              <CharcoalMascot />
              <div className="sketch-box relative z-10 mx-2 -mt-6 p-3 sm:mx-6">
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
                    desktop resumed, files and session still here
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
