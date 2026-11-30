"use client"

import {
  FileCode,
  FileImage,
  FilePen,
  FileText,
  Folder,
  Globe,
  MousePointerClick,
  Package,
  RotateCcw,
  Terminal,
  type LucideIcon,
} from "lucide-react"
import { useEffect, useRef, useState } from "react"

import {
  applyPatch,
  idleDesktop,
  restoredDesktop,
  sandboxTasks,
  taskByName,
  type AgentStatus,
  type BrowserPane,
  type DesktopState,
  type FileIcon,
  type TermLine,
  type WindowId,
} from "@/components/marketing/sandbox-tasks"
import { useSketchToast } from "@/components/marketing/shell"

export function Sandbox() {
  const [desktop, setDesktop] = useState<DesktopState>(idleDesktop)
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null)
  const [takeover, setTakeover] = useState(false)
  const [humanPos, setHumanPos] = useState({ x: 52, y: 54 })
  const timers = useRef<number[]>([])
  const termRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const stateRef = useRef(desktop)
  const toast = useSketchToast()

  function commit(next: DesktopState) {
    stateRef.current = next
    setDesktop(next)
  }

  function clearTimers() {
    timers.current.forEach((timer) => window.clearTimeout(timer))
    timers.current = []
  }

  function run(name: string) {
    clearTimers()
    setTakeover(false)
    const task = taskByName(name)
    setActiveTaskId(task.id)
    let state = stateRef.current
    for (const step of task.steps) {
      const apply = () => {
        state = applyPatch(state, step.patch)
        commit(state)
      }
      if (step.atMs === 0) apply()
      else timers.current.push(window.setTimeout(apply, step.atMs))
    }
  }

  function focusWindow(id: WindowId) {
    commit({ ...stateRef.current, focus: id })
  }

  function reset() {
    clearTimers()
    setActiveTaskId(null)
    setTakeover(false)
    commit(restoredDesktop)
    toast("Snapshot restored", "Desktop rewound cleanly; memory files intact.")
  }

  function toggleTakeover() {
    setTakeover((current) => {
      const next = !current
      if (next) {
        clearTimers()
        if (stateRef.current.status === "running") {
          commit({
            ...stateRef.current,
            status: "idle",
            lastTool: "human.takeover() · agent paused",
          })
        } else {
          commit({
            ...stateRef.current,
            lastTool: "human.takeover() · live cursor attached",
          })
        }
      } else {
        commit({
          ...stateRef.current,
          lastTool: "human.release() · agent ready",
        })
      }
      return next
    })
  }

  function handleStagePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (!takeover || !stageRef.current) return
    const rect = stageRef.current.getBoundingClientRect()
    const x = Math.max(
      6,
      Math.min(92, ((event.clientX - rect.left) / rect.width) * 100)
    )
    const y = Math.max(
      8,
      Math.min(88, ((event.clientY - rect.top) / rect.height) * 100)
    )
    setHumanPos({ x, y })
  }

  useEffect(() => {
    function onRun(event: Event) {
      run((event as CustomEvent<string>).detail)
    }
    window.addEventListener("kompyutah-run", onRun)
    return () => {
      window.removeEventListener("kompyutah-run", onRun)
      clearTimers()
    }
  }, [])

  useEffect(() => {
    const node = termRef.current
    if (node) node.scrollTop = node.scrollHeight
  }, [desktop.lines])

  return (
    <section id="sandbox" className="pt-2 pb-16 lg:pb-20">
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        <div className="os-window overflow-hidden select-none">
          {/* VNC Browser Frame Chrome */}
          <div className="os-titlebar flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-[#ff5f57]" />
                <span className="size-2.5 rounded-full bg-[#febc2e]" />
                <span className="size-2.5 rounded-full bg-[#28c840]" />
              </div>
              <div className="hidden items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-[11px] text-[var(--fg-muted)] sm:inline-flex">
                <span className="size-1.5 rounded-full bg-[#28c840]" />
                <span>vnc://kompyutah-01.cloud · display :99 · persistent</span>
              </div>
              <span className="font-mono text-[11px] text-[var(--fg-muted)] sm:hidden">
                display :99 · vnc
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <StatusPill status={desktop.status} takeover={takeover} />
              <button
                type="button"
                onClick={toggleTakeover}
                aria-pressed={takeover}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] font-medium transition-colors ${
                  takeover
                    ? "border-[var(--accent-cobalt)] bg-[var(--accent-cobalt)] text-white"
                    : "border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--fg-ink)] hover:border-[var(--fg-muted)]"
                }`}
              >
                <MousePointerClick className="size-3" aria-hidden />
                <span>{takeover ? "release control" : "take over"}</span>
              </button>
            </div>
          </div>

          {/* Interactive Desktop Surface */}
          <div
            ref={stageRef}
            onPointerMove={handleStagePointerMove}
            className={`halftone-bg relative grid min-h-[430px] grid-cols-1 items-start gap-4 bg-[var(--bg-paper)]/65 p-4 sm:p-5 lg:grid-cols-12 ${
              takeover ? "cursor-none" : ""
            }`}
          >
            {/* Agent Cursor */}
            <div
              className="pointer-events-none absolute z-30 transition-all duration-700 ease-in-out"
              style={{
                top: `${desktop.cursorTop}%`,
                left: `${desktop.cursorLeft}%`,
              }}
            >
              <CursorArrow color="#161B22" stroke="#FFFFFF" />
              <span className="ml-3 -mt-1 inline-block rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--fg-ink)] shadow-sm">
                agent
              </span>
            </div>

            {/* Human Takeover Cursor */}
            {takeover ? (
              <div
                className="pointer-events-none absolute z-40"
                style={{
                  top: `${humanPos.y}%`,
                  left: `${humanPos.x}%`,
                }}
              >
                <CursorArrow color="#2B6CE6" stroke="#FFFFFF" />
                <span className="ml-3 -mt-1 inline-block rounded-full bg-[var(--accent-cobalt)] px-2 py-0.5 font-mono text-[10px] font-medium text-white shadow-sm">
                  you
                </span>
              </div>
            ) : null}

            {/* Left Desktop Dock */}
            <div className="flex flex-wrap gap-2 lg:col-span-2 lg:flex-col">
              <DockButton
                label="terminal"
                icon={Terminal}
                active={desktop.focus === "terminal"}
                onClick={() => focusWindow("terminal")}
              />
              <DockButton
                label="chromium"
                icon={Globe}
                active={desktop.focus === "browser"}
                onClick={() => focusWindow("browser")}
              />
              <DockButton
                label="workspace/"
                icon={Folder}
                active={desktop.focus === "files"}
                onClick={() => focusWindow("files")}
              />
            </div>

            {/* Terminal Window */}
            <div
              data-window
              data-raised={desktop.focus === "terminal"}
              onClick={() => focusWindow("terminal")}
              className="os-window overflow-hidden lg:col-span-5"
            >
              <div className="os-titlebar flex items-center justify-between px-3 py-1.5 font-mono text-[11px]">
                <span className="font-medium text-[var(--fg-ink)]">
                  zsh — /home/you
                </span>
                <span className="text-[10px] text-[var(--fg-muted)]">tty1</span>
              </div>
              <div
                ref={termRef}
                className="h-64 space-y-1.5 overflow-y-auto p-3.5 font-mono text-[11.5px] leading-relaxed"
              >
                {desktop.lines.map((line) => (
                  <TerminalLine key={line.id} line={line} />
                ))}
              </div>
            </div>

            {/* Browser + Persistent Files Column */}
            <div className="space-y-4 lg:col-span-5">
              <div
                data-window
                data-raised={desktop.focus === "browser"}
                onClick={() => focusWindow("browser")}
                className="os-window overflow-hidden"
              >
                <div className="os-titlebar flex items-center justify-between gap-2 px-3 py-1.5 font-mono text-[11px]">
                  <span className="font-medium text-[var(--fg-ink)]">
                    chromium
                  </span>
                  <span className="max-w-[190px] truncate rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] text-[var(--fg-muted)]">
                    {desktop.browserUrl}
                  </span>
                </div>
                <div className="flex h-36 flex-col items-center justify-center p-4 text-center">
                  <BrowserView pane={desktop.browser} />
                </div>
              </div>

              <div
                data-window
                data-raised={desktop.focus === "files"}
                onClick={() => focusWindow("files")}
                className="os-window p-3.5"
              >
                <div className="mb-2 flex items-center justify-between font-mono text-[11px]">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <Folder
                      className="size-3.5 text-[var(--accent-cobalt)]"
                      aria-hidden
                    />
                    /home/you/workspace/
                  </span>
                  <span className="text-[var(--fg-muted)] tabular-nums">
                    {desktop.progress}%
                  </span>
                </div>

                <div className="mb-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-chrome)]">
                  <div
                    className="h-full rounded-full bg-[var(--accent-cobalt)] transition-all duration-300"
                    style={{ width: `${desktop.progress}%` }}
                  />
                </div>

                <div className="flex flex-wrap gap-1.5 font-mono text-[11px]">
                  {desktop.files.map((file) => (
                    <span
                      key={file.id}
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 ${
                        file.emphasis
                          ? "border-[var(--accent-cobalt)]/50 bg-[var(--accent-cobalt)]/10 font-medium text-[var(--fg-ink)]"
                          : "border-[var(--border-subtle)] bg-[var(--bg-chrome)]/60 text-[var(--fg-muted)]"
                      }`}
                    >
                      <FileGlyph icon={file.icon} />
                      <span>{file.label}</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Bottom VNC Tool Audit Bar */}
          <div className="os-titlebar flex flex-wrap items-center justify-between gap-2 border-t border-b-0 border-[var(--border-subtle)] px-3.5 py-2 font-mono text-[11px] text-[var(--fg-muted)]">
            <span className="truncate">
              last tool:{" "}
              <strong className="font-medium text-[var(--fg-ink)]">
                {desktop.lastTool}
              </strong>
            </span>
            <button
              type="button"
              onClick={reset}
              className="inline-flex items-center gap-1 text-[var(--fg-muted)] transition-colors hover:text-[var(--fg-ink)]"
            >
              <RotateCcw className="size-3" aria-hidden />
              <span>reset state</span>
            </button>
          </div>
        </div>

        {/* Floating Task Prompt Chips Below VNC Frame */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {sandboxTasks.map((task) => {
              const active = activeTaskId === task.id
              return (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => run(task.name)}
                  className={`rounded-full border px-3.5 py-1.5 font-mono text-xs transition-all ${
                    active
                      ? "border-[var(--accent-cobalt)] bg-[var(--accent-cobalt)] text-white shadow-sm"
                      : "btn-paper"
                  }`}
                >
                  {task.label}
                </button>
              )
            })}
          </div>

          <span className="font-note text-base text-[var(--accent-crimson)]">
            ← click a task or take over the cursor
          </span>
        </div>
      </div>
    </section>
  )
}

function StatusPill({
  status,
  takeover,
}: {
  status: AgentStatus
  takeover: boolean
}) {
  const label = takeover ? "human control" : `agent: ${status}`
  const dotColor = takeover
    ? "bg-[var(--accent-cobalt)]"
    : status === "running"
      ? "bg-[#febc2e]"
      : status === "done"
        ? "bg-[#28c840]"
        : "bg-[var(--fg-muted)]"

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-0.5 font-mono text-[10.5px] text-[var(--fg-ink)]">
      <span className={`size-1.5 rounded-full ${dotColor}`} />
      <span>{label}</span>
    </span>
  )
}

function CursorArrow({ color, stroke }: { color: string; stroke: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-5 drop-shadow-sm"
      fill={color}
      stroke={stroke}
      strokeWidth="1.6"
      strokeLinejoin="round"
    >
      <path d="M4 3 L10 20 L13.5 13.5 L20 10 Z" />
    </svg>
  )
}

const fileGlyphs: Record<FileIcon, LucideIcon> = {
  file: FileText,
  code: FileCode,
  note: FilePen,
  image: FileImage,
  package: Package,
}

function FileGlyph({ icon }: { icon: FileIcon }) {
  const Glyph = fileGlyphs[icon]
  return <Glyph className="size-3" aria-hidden />
}

function DockButton({
  icon: Icon,
  label,
  active,
  onClick,
}: {
  icon: LucideIcon
  label: string
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left font-mono text-[11px] transition-all lg:w-full ${
        active
          ? "border-[var(--accent-cobalt)] bg-[var(--bg-surface)] font-medium text-[var(--fg-ink)] shadow-sm"
          : "border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg-ink)]"
      }`}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden />
      <span>{label}</span>
    </button>
  )
}

function TerminalLine({ line }: { line: TermLine }) {
  if (line.kind === "shell") {
    return (
      <p className="text-[var(--fg-ink)]">
        <span className="font-semibold text-[var(--accent-cobalt)]">$</span>{" "}
        {line.text}
      </p>
    )
  }
  if (line.kind === "user") {
    return (
      <p>
        <span className="text-[var(--fg-muted)]">{line.lead}</span>{" "}
        <span className="text-[var(--fg-ink)]">{line.text}</span>
        {line.blink ? (
          <span className="cursor-blink ml-0.5 text-[var(--accent-cobalt)]">
            █
          </span>
        ) : null}
      </p>
    )
  }
  const tone =
    line.kind === "dim"
      ? "text-[var(--fg-muted)]"
      : line.kind === "strong"
        ? "font-semibold text-[#28c840]"
        : "text-[var(--fg-ink)]"
  return <p className={tone}>{line.text}</p>
}

function BrowserView({ pane }: { pane: BrowserPane }) {
  if (pane.kind === "ready") {
    return (
      <div className="space-y-1">
        <p className="text-sm font-medium text-[var(--fg-ink)]">
          live browser viewport
        </p>
        <p className="font-mono text-[11px] text-[var(--fg-muted)]">
          cookies, logins & tabs stay signed in
        </p>
      </div>
    )
  }
  if (pane.kind === "stories") {
    return (
      <div className="w-full space-y-1 text-left font-mono text-[10.5px]">
        <p className="border-b border-[var(--border-subtle)] pb-1 font-semibold text-[var(--fg-ink)]">
          {pane.heading}
        </p>
        {pane.rows.map((row) => (
          <p key={row} className="truncate text-[var(--fg-muted)]">
            {row}
          </p>
        ))}
      </div>
    )
  }
  if (pane.kind === "verified") {
    return (
      <div className="rounded-lg border border-[#28c840]/40 bg-[#28c840]/10 px-4 py-2.5">
        <p className="text-xs font-semibold text-[var(--fg-ink)]">
          {pane.title}
        </p>
        <p className="font-mono mt-0.5 text-[10.5px] text-[var(--fg-muted)]">
          {pane.detail}
        </p>
      </div>
    )
  }
  return (
    <div className="w-full space-y-1.5 text-left font-mono text-[11px]">
      <p className="truncate rounded border border-[var(--border-subtle)] bg-[var(--bg-chrome)] px-2.5 py-1.5 text-[var(--fg-ink)]">
        {pane.status}
      </p>
      <p className="text-[10.5px] text-[#28c840]">{pane.detail}</p>
    </div>
  )
}
