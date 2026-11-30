"use client"

import { Check, Copy, FileText, Folder, Lock } from "lucide-react"
import Image from "next/image"
import { useState } from "react"

import { useSketchToast } from "@/components/marketing/shell"

const ENDPOINT_JSON = `{
  "mcpServers": {
    "kompyutah": {
      "url": "https://mcp.kompyutah.dev/u/you"
    }
  }
}`

const MCP_TOOLS = ["click", "type", "screenshot", "shell"] as const

const AUDIT_TRAIL = [
  { time: "09:14:02", event: "mcp.open(url)", tone: "muted" },
  { time: "09:14:05", event: "mcp.click(412, 228)", tone: "muted" },
  {
    time: "09:14:09",
    event: "human.takeover() · paused agent",
    tone: "cobalt",
  },
  { time: "09:14:18", event: "human.resume()", tone: "green" },
] as const

const LAPTOP_PAINS = [
  "fighting over your own mouse & keyboard",
  "giving shell access to your personal files",
  "losing tabs and state when you close the lid",
] as const

const CLOUD_GAINS = [
  "isolated per-user cloud desktop",
  "persistent logins & working memory",
  "watch or intervene from any browser tab",
] as const

export function Storyboard() {
  const [copied, setCopied] = useState(false)
  const toast = useSketchToast()

  async function copyEndpoint() {
    try {
      await navigator.clipboard.writeText(ENDPOINT_JSON)
      setCopied(true)
      toast(
        "MCP endpoint copied",
        "Add it to any MCP-compatible client to drive your desktop."
      )
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      toast("Copy manually", "https://mcp.kompyutah.dev/u/you")
    }
  }

  return (
    <section id="how-it-works" className="py-20">
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        <div className="mb-10 max-w-2xl">
          <h2 className="text-3xl font-semibold tracking-tight text-[var(--fg-ink)] sm:text-4xl">
            a computer built to stay on for your agent.
          </h2>
          <p className="mt-2.5 text-base text-[var(--fg-muted)]">
            files, logins, and browser state persist between sessions—without
            touching your laptop.
          </p>
        </div>

        {/* Asymmetric 3-Panel Visual Bento */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Panel 1: Persistent Desktop */}
          <div className="os-window flex flex-col justify-between p-6 lg:col-span-7">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs text-[var(--fg-muted)]">
                  01 · one desktop, stays yours
                </span>
                <span className="font-note text-lg text-[var(--accent-crimson)]">
                  still here tomorrow
                </span>
              </div>
              <h3 className="mt-2 text-lg font-semibold tracking-tight">
                one persistent home directory &amp; browser profile
              </h3>
              <p className="mt-1 text-sm text-[var(--fg-muted)]">
                no re-authenticating on every run. open tabs, cookies, and
                working notes remain exactly where your agent left them.
              </p>
            </div>

            {/* Miniature Persistent Desktop Visual */}
            <div className="halftone-bg mt-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-3.5">
              <div className="os-window overflow-hidden">
                <div className="os-titlebar flex items-center justify-between px-3 py-1.5">
                  <div className="flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-[#ff5f57]" />
                    <span className="size-2 rounded-full bg-[#febc2e]" />
                    <span className="size-2 rounded-full bg-[#28c840]" />
                  </div>
                  <div className="flex items-center gap-1.5 font-mono text-[10px]">
                    <span className="rounded bg-[var(--bg-surface)] px-2 py-0.5 text-[var(--fg-ink)]">
                      github.com
                    </span>
                    <span className="rounded px-2 py-0.5 text-[var(--fg-muted)]">
                      linear.app
                    </span>
                    <span className="hidden rounded px-2 py-0.5 text-[var(--fg-muted)] sm:inline">
                      docs
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#28c840]">
                    <Lock className="size-2.5" aria-hidden />
                    <span>signed in</span>
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 p-3.5">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-chrome)] px-2.5 py-1">
                      <FileText
                        className="size-3 text-[var(--accent-cobalt)]"
                        aria-hidden
                      />
                      <span>memory.md</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-chrome)] px-2.5 py-1">
                      <Lock
                        className="size-3 text-[var(--fg-muted)]"
                        aria-hidden
                      />
                      <span>cookies.db</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-chrome)] px-2.5 py-1">
                      <Folder
                        className="size-3 text-[var(--accent-sky)]"
                        aria-hidden
                      />
                      <span>exports/</span>
                    </span>
                  </div>

                  {/* Hand-drawn crimson accent arrow */}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 72 18"
                    className="h-4 w-16 text-[var(--accent-crimson)]"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  >
                    <path d="M2 13 Q32 4, 68 11" />
                  </svg>
                </div>
              </div>
            </div>
          </div>

          {/* Panel 2: One MCP Endpoint */}
          <div className="os-window flex flex-col justify-between p-6 lg:col-span-5">
            <div>
              <span className="font-mono text-xs text-[var(--fg-muted)]">
                02 · one mcp endpoint
              </span>
              <h3 className="mt-2 text-lg font-semibold tracking-tight">
                wire any agent with one url
              </h3>
              <p className="mt-1 text-sm text-[var(--fg-muted)]">
                zero local daemons or fragile browser drivers. point your client
                at one endpoint to drive the whole machine.
              </p>
            </div>

            <div className="mt-5 space-y-3">
              <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-paper)]">
                <div className="os-titlebar flex items-center justify-between px-3 py-1.5 font-mono text-[10.5px]">
                  <span className="text-[var(--fg-muted)]">mcp.json</span>
                  <button
                    type="button"
                    onClick={copyEndpoint}
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[var(--fg-muted)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--fg-ink)]"
                  >
                    {copied ? (
                      <Check className="size-2.5 text-[#28c840]" aria-hidden />
                    ) : (
                      <Copy className="size-2.5" aria-hidden />
                    )}
                    <span>{copied ? "copied" : "copy"}</span>
                  </button>
                </div>
                <pre className="overflow-x-auto p-3 font-mono text-[11px] leading-relaxed text-[var(--fg-ink)]">
                  <code>{ENDPOINT_JSON}</code>
                </pre>
              </div>

              <div className="flex items-center gap-2">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 28 20"
                  className="h-4 w-6 shrink-0 text-[var(--accent-pen)]"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M2 4 C8 14, 16 14, 24 12" />
                  <path d="M19 8 L25 12 L20 16" />
                </svg>
                <div className="flex flex-wrap gap-1.5">
                  {MCP_TOOLS.map((tool) => (
                    <span
                      key={tool}
                      className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-chrome)] px-2.5 py-0.5 font-mono text-[10.5px] text-[var(--fg-ink)]"
                    >
                      {tool}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Panel 3: Watch Live, Step In Anytime */}
          <div className="os-window overflow-hidden lg:col-span-12">
            <div className="grid grid-cols-1 lg:grid-cols-12">
              {/* Left: Shared VNC Viewport */}
              <div className="border-b border-[var(--border-subtle)] p-6 lg:col-span-7 lg:border-r lg:border-b-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs text-[var(--fg-muted)]">
                    03 · watch live, step in anytime
                  </span>
                  <span className="font-note text-base text-[var(--accent-pen)]">
                    shared vnc frame
                  </span>
                </div>
                <h3 className="mt-2 text-lg font-semibold tracking-tight">
                  take the wheel whenever it hesitates
                </h3>
                <p className="mt-1 text-sm text-[var(--fg-muted)]">
                  watch the same desktop over browser vnc. solve a 2fa prompt or
                  drag a file, then hand control right back to the agent.
                </p>

                <div className="halftone-bg relative mt-5 flex h-40 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-4">
                  <div className="os-window w-full max-w-sm p-3.5">
                    <div className="flex items-center justify-between font-mono text-[10.5px] text-[var(--fg-muted)]">
                      <span>sso.provider.com</span>
                      <span>2fa check</span>
                    </div>
                    <div className="mt-2.5 flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-chrome)]/60 px-3 py-2">
                      <span className="font-mono text-xs text-[var(--fg-ink)]">
                        approve sign-in?
                      </span>
                      <span className="rounded-full bg-[var(--accent-cobalt)] px-2.5 py-0.5 font-mono text-[10px] font-medium text-white">
                        confirm
                      </span>
                    </div>
                  </div>

                  {/* Agent Cursor */}
                  <div className="pointer-events-none absolute top-6 left-10 flex items-center gap-1">
                    <span className="size-2.5 rotate-12 rounded-xs bg-[var(--fg-ink)]" />
                    <span className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10px] shadow-xs">
                      agent (paused)
                    </span>
                  </div>

                  {/* Human Cursor */}
                  <div className="pointer-events-none absolute right-10 bottom-5 flex items-center gap-1">
                    <span className="size-2.5 -rotate-12 rounded-xs bg-[var(--accent-cobalt)]" />
                    <span className="rounded-full bg-[var(--accent-cobalt)] px-2 py-0.5 font-mono text-[10px] text-white shadow-xs">
                      you
                    </span>
                  </div>
                </div>
              </div>

              {/* Right: Live Audit Trail */}
              <div className="flex flex-col justify-between bg-[var(--bg-chrome)]/45 p-6 lg:col-span-5">
                <div>
                  <div className="flex items-center justify-between font-mono text-[11px] text-[var(--fg-muted)]">
                    <span>session audit trail</span>
                    <span>recorded</span>
                  </div>
                  <div className="mt-4 space-y-2.5">
                    {AUDIT_TRAIL.map((row) => (
                      <div
                        key={row.time}
                        className="flex items-center gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-[11px]"
                      >
                        <span className="shrink-0 text-[var(--fg-muted)] tabular-nums">
                          {row.time}
                        </span>
                        <span
                          className={
                            row.tone === "cobalt"
                              ? "font-medium text-[var(--accent-cobalt)]"
                              : row.tone === "green"
                                ? "font-medium text-[#28c840]"
                                : "text-[var(--fg-ink)]"
                          }
                        >
                          {row.event}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <p className="mt-4 font-mono text-[11px] text-[var(--fg-muted)]">
                  every tool call &amp; human handoff stays inspectable.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* 2-Panel Zine Contrast Strip (Off the personal computer) */}
        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
          {/* Left: On your laptop */}
          <div className="os-window flex flex-col justify-between p-6">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold tracking-tight text-[var(--fg-ink)]">
                  on your laptop
                </span>
                <span
                  aria-hidden="true"
                  className="font-mono text-xs text-[var(--fg-muted)]"
                >
                  ( x_x )
                </span>
              </div>

              <ul className="mt-4 space-y-2.5 text-sm text-[var(--fg-muted)]">
                {LAPTOP_PAINS.map((pain) => (
                  <li key={pain} className="flex items-start gap-2.5">
                    <span
                      aria-hidden="true"
                      className="font-note text-lg leading-none text-[var(--accent-crimson)]"
                    >
                      ×
                    </span>
                    <span className="decoration-[var(--accent-crimson)]/60 line-through">
                      {pain}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <p className="font-note mt-5 text-base text-[var(--accent-crimson)]">
              local agents belong on their own machine
            </p>
          </div>

          {/* Right: On kompyutah */}
          <div className="os-window flex items-start justify-between gap-4 border-[var(--accent-cobalt)]/45 p-6">
            <div className="flex-1">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold tracking-tight text-[var(--fg-ink)]">
                  on kompyutah
                </span>
                <span
                  aria-hidden="true"
                  className="font-mono text-xs text-[var(--accent-cobalt)]"
                >
                  ( ^ ω ^ )
                </span>
              </div>

              <ul className="mt-4 space-y-2.5 text-sm text-[var(--fg-ink)]">
                {CLOUD_GAINS.map((gain) => (
                  <li key={gain} className="flex items-start gap-2.5">
                    <Check
                      className="mt-0.5 size-4 shrink-0 text-[var(--accent-cobalt)]"
                      aria-hidden
                    />
                    <span>{gain}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="hidden shrink-0 overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[#FAF9F5] p-1 sm:block">
              <Image
                src="/art/operator-desk.jpg"
                alt="Calm operator at a cloud desktop"
                width={96}
                height={72}
                className="h-[72px] w-[96px] rounded object-cover"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
