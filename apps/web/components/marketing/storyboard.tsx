"use client"

import {
  Check,
  Copy,
  FileText,
  Folder,
  HardDrive,
  Lock,
  MonitorPlay,
  Plug,
} from "lucide-react"
import { motion } from "motion/react"
import Image from "next/image"
import { useState } from "react"

import {
  Reveal,
  SPRING_SNAPPY,
  SpringHover,
  StaggerGroup,
  StaggerItem,
} from "@/components/marketing/motion-primitives"
import { useSketchToast } from "@/components/marketing/shell"

const MCP_TOOLS = [
  "desktop_browser",
  "desktop_ui",
  "desktop_shell",
  "desktop_file",
  "desktop_snapshot",
] as const

const AUDIT_TRAIL = [
  { time: "09:14:02", event: "desktop_browser open", tone: "muted" },
  { time: "09:14:05", event: "desktop_browser click", tone: "muted" },
  {
    time: "09:14:09",
    event: "human.takeover · writes blocked",
    tone: "cobalt",
  },
  { time: "09:14:18", event: "human.release", tone: "green" },
] as const

const LAPTOP_PAINS = [
  "the agent shares your mouse and keyboard",
  "the agent can reach your personal files",
  "work stops when your laptop sleeps",
] as const

const CLOUD_GAINS = [
  "isolated per-user cloud desktop",
  "saved logins and files",
  "watch or intervene from any browser tab",
] as const

const EQ_HEIGHTS = [8, 12, 18, 24, 16, 26, 20, 14, 22, 12, 8] as const

function ActivityDots({ align = "start" }: { align?: "start" | "end" }) {
  return (
    <div
      aria-hidden="true"
      className={`mb-5 flex items-center gap-1.5 ${
        align === "end" ? "justify-end" : "justify-start"
      }`}
    >
      {EQ_HEIGHTS.map((height, index) => (
        <span
          key={index}
          className="eq-dot w-1 rounded-full bg-[var(--fg-ink)]/35"
          style={{
            height: `${height}px`,
            animationDelay: `${index * 110}ms`,
          }}
        />
      ))}
    </div>
  )
}

export function Storyboard({
  snippet,
  endpoint,
}: {
  snippet: string
  endpoint: string
}) {
  const [copied, setCopied] = useState(false)
  const toast = useSketchToast()

  async function copyEndpoint() {
    try {
      await navigator.clipboard.writeText(endpoint)
      setCopied(true)
      toast(
        "MCP endpoint copied",
        "Add it to any MCP-compatible client to drive your desktop."
      )
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      toast("Copy manually", endpoint)
    }
  }

  return (
    <section id="how-it-works" className="py-20">
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        <Reveal className="mb-14 max-w-2xl">
          <h2 className="text-3xl font-semibold tracking-tight text-[var(--fg-ink)] sm:text-4xl">
            a computer that stays on for your agent.
          </h2>
          <p className="mt-2.5 text-base text-[var(--fg-muted)]">
            files, logins, and browser cookies stay between sessions. none of it
            runs on your laptop.
          </p>
        </Reveal>

        <div className="space-y-12 lg:space-y-16">
          {/* Row 1: Persistent Desktop & Logins (copy left, window right) */}
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <ActivityDots />
              <div className="flex flex-col items-start gap-2.5">
                <Reveal delay={0} y={12} scale={0.94}>
                  <div className="bubble-aqua">
                    pick up the linear triage from yesterday&apos;s tabs
                  </div>
                </Reveal>
                <Reveal delay={0.14} y={12} scale={0.94}>
                  <div className="bubble-peach">still signed in. on it!</div>
                </Reveal>
              </div>

              <Reveal delay={0.2} y={14} className="mt-7">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--accent-crimson)]">
                  <HardDrive className="size-3" aria-hidden />
                  persistent home &amp; browser profile
                </span>
                <h3 className="mt-1.5 text-xl font-semibold tracking-tight text-[var(--fg-ink)]">
                  still here tomorrow
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--fg-muted)]">
                  files and browser logins stay on disk. after an idle pause,
                  the browser opens at a blank page and terminal programs have
                  stopped.
                </p>
              </Reveal>
            </div>

            <Reveal delay={0.1} y={20} scale={0.98} className="lg:col-span-7">
              <div className="halftone-bg rounded-2xl border border-[var(--border-subtle)] bg-gradient-to-br from-[#dcebff]/55 via-[var(--bg-paper)] to-[#eef6ff]/45 p-4 sm:p-6">
                <div className="os-window overflow-hidden">
                  <div className="os-titlebar flex items-center justify-between px-3.5 py-2">
                    <div className="flex items-center gap-1.5">
                      <span className="size-2.5 rounded-full bg-[#ff5f57]" />
                      <span className="size-2.5 rounded-full bg-[#febc2e]" />
                      <span className="size-2.5 rounded-full bg-[#28c840]" />
                    </div>
                    <div className="flex items-center gap-1.5 font-mono text-[10.5px]">
                      <span className="rounded bg-[var(--bg-surface)] px-2 py-0.5 text-[var(--fg-ink)] shadow-2xs">
                        github.com
                      </span>
                      <span className="rounded px-2 py-0.5 text-[var(--fg-muted)]">
                        linear.app
                      </span>
                      <span className="hidden rounded px-2 py-0.5 text-[var(--fg-muted)] sm:inline">
                        docs
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 font-mono text-[10.5px] text-[#28c840]">
                      <Lock className="size-2.5" aria-hidden />
                      <span>signed in</span>
                    </span>
                  </div>

                  <div className="space-y-4 p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                        <motion.span
                          whileHover={{ y: -2, scale: 1.04 }}
                          transition={SPRING_SNAPPY}
                          className="inline-flex cursor-default items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-chrome)] px-2.5 py-1"
                        >
                          <FileText
                            className="size-3 text-[var(--accent-cobalt)]"
                            aria-hidden
                          />
                          <span>memory.md</span>
                        </motion.span>
                        <motion.span
                          whileHover={{ y: -2, scale: 1.04 }}
                          transition={SPRING_SNAPPY}
                          className="inline-flex cursor-default items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-chrome)] px-2.5 py-1"
                        >
                          <Lock
                            className="size-3 text-[var(--fg-muted)]"
                            aria-hidden
                          />
                          <span>cookies.db</span>
                        </motion.span>
                        <motion.span
                          whileHover={{ y: -2, scale: 1.04 }}
                          transition={SPRING_SNAPPY}
                          className="inline-flex cursor-default items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-chrome)] px-2.5 py-1"
                        >
                          <Folder
                            className="size-3 text-[var(--accent-sky)]"
                            aria-hidden
                          />
                          <span>exports/</span>
                        </motion.span>
                      </div>

                      <span className="font-note text-lg text-[var(--accent-crimson)]">
                        disk kept on idle
                      </span>
                    </div>

                    <div className="rounded-lg border border-dashed border-[var(--border-subtle)] bg-[var(--bg-paper)] px-3.5 py-2.5 font-mono text-[11px] text-[var(--fg-muted)]">
                      linux desktop · 2 cpu · 1.5 gb ram · 8 gb disk
                    </div>
                  </div>
                </div>
              </div>
            </Reveal>
          </div>

          {/* Row 2: One MCP Endpoint (window left, copy right) */}
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <Reveal
              delay={0.1}
              y={20}
              scale={0.98}
              className="order-2 lg:order-1 lg:col-span-7"
            >
              <div className="halftone-bg rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-paper)] p-4 sm:p-6">
                <div className="os-window overflow-hidden">
                  <div className="os-titlebar flex items-center justify-between px-3.5 py-2 font-mono text-[10.5px]">
                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="size-2.5 rounded-full bg-[#ff5f57]" />
                        <span className="size-2.5 rounded-full bg-[#febc2e]" />
                        <span className="size-2.5 rounded-full bg-[#28c840]" />
                      </div>
                      <span className="text-[var(--fg-muted)]">mcp.json</span>
                    </div>
                    <motion.button
                      type="button"
                      onClick={copyEndpoint}
                      whileHover={{ scale: 1.04 }}
                      whileTap={{ scale: 0.94 }}
                      transition={SPRING_SNAPPY}
                      className="inline-flex cursor-pointer items-center gap-1 rounded px-2 py-0.5 text-[var(--fg-muted)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--fg-ink)]"
                    >
                      {copied ? (
                        <Check className="size-3 text-[#28c840]" aria-hidden />
                      ) : (
                        <Copy className="size-3" aria-hidden />
                      )}
                      <span>{copied ? "copied" : "copy"}</span>
                    </motion.button>
                  </div>
                  <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-[var(--fg-ink)]">
                    <code>{snippet}</code>
                  </pre>
                </div>

                <StaggerGroup
                  stagger={0.045}
                  delayChildren={0.12}
                  className="mt-4 flex flex-wrap items-center gap-1.5"
                >
                  {MCP_TOOLS.map((tool) => (
                    <StaggerItem key={tool}>
                      <motion.span
                        whileHover={{ y: -2, scale: 1.04 }}
                        transition={SPRING_SNAPPY}
                        className="inline-block cursor-default rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-[10.5px] text-[var(--fg-ink)] shadow-2xs"
                      >
                        {tool}
                      </motion.span>
                    </StaggerItem>
                  ))}
                </StaggerGroup>
              </div>
            </Reveal>

            <div className="order-1 lg:order-2 lg:col-span-5">
              <ActivityDots align="end" />
              <div className="flex flex-col items-end gap-2.5 text-left">
                <Reveal delay={0} y={12} scale={0.94}>
                  <div className="bubble-aqua">
                    do i need a local daemon for claude or cursor?
                  </div>
                </Reveal>
                <Reveal delay={0.14} y={12} scale={0.94}>
                  <div className="bubble-peach">nope. just one url</div>
                </Reveal>
              </div>

              <Reveal delay={0.2} y={14} className="mt-7 lg:text-right">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--accent-pen)] lg:justify-end">
                  <Plug className="size-3" aria-hidden />
                  one mcp endpoint
                </span>
                <h3 className="mt-1.5 text-xl font-semibold tracking-tight text-[var(--fg-ink)]">
                  wire any agent with one url
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--fg-muted)]">
                  there is nothing to install on your computer. point claude
                  desktop, cursor, or any mcp client at one url and sign in. the
                  agent can then use the browser, desktop apps, terminal, files,
                  and snapshots.
                </p>
              </Reveal>
            </div>
          </div>

          {/* Row 3: Live Browser VNC & Human Takeover (copy left, window right) */}
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <ActivityDots />
              <div className="flex flex-col items-start gap-2.5">
                <Reveal delay={0} y={12} scale={0.94}>
                  <div className="bubble-aqua">
                    2fa prompt popped up. stepping in
                  </div>
                </Reveal>
                <Reveal delay={0.14} y={12} scale={0.94}>
                  <div className="bubble-peach">agent paused</div>
                </Reveal>
              </div>

              <Reveal delay={0.2} y={14} className="mt-7">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--accent-cobalt)]">
                  <MonitorPlay className="size-3" aria-hidden />
                  live view &amp; audit log
                </span>
                <h3 className="mt-1.5 text-xl font-semibold tracking-tight text-[var(--fg-ink)]">
                  step in when the agent needs you
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--fg-muted)]">
                  watch the same desktop live in your browser. when a 2fa prompt
                  appears, take control, finish it, and hand control back. while
                  you hold control, the agent&apos;s clicks and typing are
                  blocked. the audit log records tool calls and handoffs.
                </p>
              </Reveal>
            </div>

            <Reveal delay={0.1} y={20} scale={0.98} className="lg:col-span-7">
              <div className="os-window overflow-hidden">
                <div className="grid grid-cols-1 sm:grid-cols-12">
                  <div className="halftone-bg relative flex min-h-[190px] items-center justify-center border-b border-[var(--border-subtle)] bg-[var(--bg-paper)] p-5 sm:col-span-7 sm:border-r sm:border-b-0">
                    <div className="os-window w-full max-w-[240px] p-3.5">
                      <div className="flex items-center justify-between font-mono text-[10px] text-[var(--fg-muted)]">
                        <span>sso.provider.com</span>
                        <span>2fa check</span>
                      </div>
                      <div className="mt-2.5 flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-chrome)]/60 px-3 py-2">
                        <span className="font-mono text-[11px] text-[var(--fg-ink)]">
                          approve sign-in?
                        </span>
                        <span className="rounded-full bg-[var(--accent-cobalt)] px-2.5 py-0.5 font-mono text-[10px] font-medium text-white">
                          confirm
                        </span>
                      </div>
                    </div>

                    <motion.div
                      animate={{ y: [0, -3, 0] }}
                      transition={{
                        duration: 3.2,
                        repeat: Infinity,
                        ease: "easeInOut",
                      }}
                      className="pointer-events-none absolute top-4 left-4 flex items-center gap-1"
                    >
                      <span className="size-2 rotate-12 rounded-xs bg-[var(--fg-ink)]" />
                      <span className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[9.5px] shadow-xs">
                        agent (paused)
                      </span>
                    </motion.div>

                    <motion.div
                      animate={{ y: [0, -3, 0] }}
                      transition={{
                        duration: 3.2,
                        delay: 1.6,
                        repeat: Infinity,
                        ease: "easeInOut",
                      }}
                      className="pointer-events-none absolute right-4 bottom-4 flex items-center gap-1"
                    >
                      <span className="size-2 -rotate-12 rounded-xs bg-[var(--accent-cobalt)]" />
                      <span className="rounded-full bg-[var(--accent-cobalt)] px-2 py-0.5 font-mono text-[9.5px] text-white shadow-xs">
                        you
                      </span>
                    </motion.div>
                  </div>

                  <div className="flex flex-col justify-between bg-[var(--bg-chrome)]/45 p-4 sm:col-span-5">
                    <div>
                      <div className="flex items-center justify-between font-mono text-[10.5px] text-[var(--fg-muted)]">
                        <span>audit trail</span>
                        <span>recorded</span>
                      </div>
                      <StaggerGroup
                        stagger={0.07}
                        delayChildren={0.18}
                        className="mt-3 space-y-2"
                      >
                        {AUDIT_TRAIL.map((row) => (
                          <StaggerItem key={row.time}>
                            <div className="flex items-center gap-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-[10px]">
                              <span className="shrink-0 text-[var(--fg-muted)] tabular-nums">
                                {row.time}
                              </span>
                              <span
                                className={
                                  row.tone === "cobalt"
                                    ? "truncate font-medium text-[var(--accent-cobalt)]"
                                    : row.tone === "green"
                                      ? "truncate font-medium text-[#28c840]"
                                      : "truncate text-[var(--fg-ink)]"
                                }
                              >
                                {row.event}
                              </span>
                            </div>
                          </StaggerItem>
                        ))}
                      </StaggerGroup>
                    </div>
                    <p className="mt-3 font-mono text-[10px] text-[var(--fg-muted)]">
                      every tool call &amp; handoff stays inspectable.
                    </p>
                  </div>
                </div>
              </div>
            </Reveal>
          </div>
        </div>

        {/* 2-Panel Zine Contrast Strip (Off the personal computer) */}
        <StaggerGroup
          stagger={0.1}
          className="mt-16 grid grid-cols-1 gap-5 md:grid-cols-2"
        >
          <StaggerItem className="flex">
            <SpringHover className="flex w-full">
              <div className="os-window flex w-full flex-col justify-between p-6">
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
                  give the agent its own machine
                </p>
              </div>
            </SpringHover>
          </StaggerItem>

          <StaggerItem className="flex">
            <SpringHover className="flex w-full">
              <div className="os-window flex w-full items-start justify-between gap-4 border-[var(--accent-cobalt)]/45 p-6">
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
            </SpringHover>
          </StaggerItem>
        </StaggerGroup>
      </div>
    </section>
  )
}
