"use client"

import { Check, Copy, Play } from "lucide-react"
import Image from "next/image"
import Link from "next/link"
import { useState } from "react"

import { OperatorIdMascot } from "@/components/marketing/mascot-canvas"
import {
  requestSandboxTask,
  useSketchToast,
} from "@/components/marketing/shell"

const MCP_SNIPPET = `{
  "mcpServers": {
    "kompyutah": {
      "url": "https://mcp.kompyutah.dev/u/you"
    }
  }
}`

export function Hero() {
  const [copied, setCopied] = useState(false)
  const toast = useSketchToast()

  async function copyMcpConfig() {
    try {
      await navigator.clipboard.writeText(MCP_SNIPPET)
      setCopied(true)
      toast(
        "MCP config copied",
        "Paste into Claude Desktop, Cursor, or any MCP client."
      )
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      toast("Copy manually", "https://mcp.kompyutah.dev/u/you")
    }
  }

  return (
    <section className="relative overflow-hidden pt-10 pb-8 lg:pt-14 lg:pb-10">
      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        {/* Desktop perimeter collage artifacts (Heyclicky-inspired spatial stage) */}
        <div className="pointer-events-none relative lg:min-h-[420px]">
          {/* Top-Left: Soyacomu-inspired interactive ID photo mascot */}
          <div className="pointer-events-auto hidden lg:absolute lg:top-0 lg:left-2 lg:block lg:-rotate-2">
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
          </div>

          {/* Lower-Left: Die-cut folder sticker + nametag + kaomoji */}
          <div className="pointer-events-auto hidden lg:absolute lg:bottom-2 lg:left-12 lg:flex lg:items-end lg:gap-4">
            <div className="flex rotate-2 flex-col items-center">
              <Image
                src="/art/folder-memory.jpg"
                alt="Persistent agent memory folder sticker"
                width={118}
                height={118}
                className="sticker-blend h-[118px] w-[118px] object-contain"
              />
              <span className="font-mono mt-1 text-[11px] text-[var(--fg-muted)]">
                agent-memory/
              </span>
            </div>

            <div className="mb-7 flex flex-col items-start gap-3">
              <span
                aria-hidden="true"
                className="font-mono text-xs text-[var(--fg-muted)]"
              >
                ^ ω ^
              </span>
              <div className="-rotate-3 overflow-hidden rounded-md border border-[var(--border-subtle)] bg-white shadow-sm">
                <div className="bg-[var(--accent-crimson)] px-2.5 py-0.5 text-center text-[8px] font-bold tracking-widest text-white uppercase">
                  hello · my name is
                </div>
                <div className="font-note px-3 py-1 text-center text-lg leading-tight font-bold text-[#161B22]">
                  kompyutah
                </div>
              </div>
            </div>
          </div>

          {/* Top-Right: Clean mini MCP config window */}
          <div className="pointer-events-auto hidden lg:absolute lg:top-1 lg:right-4 lg:block lg:w-[272px] lg:rotate-2">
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
                  onClick={copyMcpConfig}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] text-[var(--fg-muted)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--fg-ink)]"
                >
                  {copied ? (
                    <Check className="size-2.5 text-[#28c840]" aria-hidden />
                  ) : (
                    <Copy className="size-2.5" aria-hidden />
                  )}
                  <span>{copied ? "copied" : "copy"}</span>
                </button>
              </div>
              <pre className="overflow-x-auto p-3 font-mono text-[10.5px] leading-relaxed text-[var(--fg-ink)]">
                <code>{MCP_SNIPPET}</code>
              </pre>
            </div>
          </div>

          {/* Lower-Right: display-99.vnc vignette window + midnight mug sticker */}
          <div className="pointer-events-auto hidden lg:absolute lg:right-2 lg:bottom-0 lg:flex lg:items-end lg:gap-3">
            <div className="mb-10 flex flex-col items-end gap-2">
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
                className="sticker-blend h-[84px] w-[84px] rotate-6 object-contain"
              />
            </div>

            <div className="-rotate-2">
              <div className="os-window w-[216px] overflow-hidden">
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
                    className="h-auto w-full rounded-[6px] object-cover"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Uncluttered Center Stage */}
          <div className="pointer-events-auto relative z-10 mx-auto flex max-w-xl flex-col items-center pt-6 pb-8 text-center lg:pt-20 lg:pb-12">
            <h1 className="text-5xl font-semibold tracking-[-0.045em] text-[var(--fg-ink)] sm:text-7xl">
              kompyutah
            </h1>

            <p className="mt-3 text-base text-[var(--fg-muted)] sm:text-lg">
              a persistent cloud desktop for your ai agent
            </p>

            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/auth/sign-in"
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
            </div>

            <p className="font-mono mt-4 text-[11px] text-[var(--fg-muted)]">
              one mcp endpoint · live vnc in browser · no local install
            </p>
          </div>
        </div>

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
