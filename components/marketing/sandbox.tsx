"use client"

import {
  Cat,
  FileCode,
  FileImage,
  FilePen,
  FileText,
  Folder,
  Globe,
  Package,
  Terminal,
  Zap,
  type LucideIcon,
} from "lucide-react"
import { useEffect, useRef, useState } from "react"

import {
  applyPatch,
  idleDesktop,
  restoredDesktop,
  sandboxTasks,
  taskByName,
  type BrowserPane,
  type DesktopState,
  type FileIcon,
  type TermLine,
  type WindowId,
} from "@/components/marketing/sandbox-tasks"
import { useSketchToast } from "@/components/marketing/shell"

export function Sandbox() {
  const [desktop, setDesktop] = useState<DesktopState>(idleDesktop)
  const [clock, setClock] = useState("23:36 WIB")
  const timers = useRef<number[]>([])
  const termRef = useRef<HTMLDivElement>(null)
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
    const task = taskByName(name)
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
    commit(restoredDesktop)
    toast("Snapshot Restored", "VM state rewound cleanly in 140ms.")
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
    const format = () =>
      new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Jakarta",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).format(new Date()) + " WIB"
    setClock(format())
    const timer = window.setInterval(() => setClock(format()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    const node = termRef.current
    if (node) node.scrollTop = node.scrollHeight
  }, [desktop.lines])

  return (
    <section id="sandbox" className="py-16 lg:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto mb-10 max-w-3xl text-center">
          <span className="font-mono rounded-full border-2 border-current px-3 py-1 text-xs tracking-widest uppercase">
            Interactive Sandbox Preview
          </span>
          <h2 className="font-sketch mt-4 text-3xl font-bold sm:text-5xl">
            Give your agent eyes, hands & a real OS.
          </h2>
          <p className="font-hand mt-2 text-xl opacity-85">
            Click a task prompt below and watch the simulated cloud agent move
            its cursor, open apps, and execute workflows in real time.
          </p>
        </div>

        <div className="sketch-box mb-6 flex flex-col items-stretch justify-between gap-4 p-4 md:flex-row md:items-center">
          <div className="flex items-center gap-2 font-mono text-sm">
            <span className="font-bold">PROMPT &gt;</span>
            <span className="italic opacity-85">{desktop.prompt}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {sandboxTasks.map((task, index) => (
              <button
                key={task.id}
                type="button"
                className="sketch-btn px-3 py-1.5 font-mono text-xs font-bold"
                onClick={() => run(task.name)}
              >
                {index + 1}. &quot;{task.name}&quot;
              </button>
            ))}
          </div>
        </div>

        <div className="sketch-box-alt relative flex min-h-[520px] flex-col justify-between overflow-hidden select-none">
          <div className="os-chrome flex flex-wrap items-center justify-between gap-2 border-b-2 border-current px-4 py-2 font-mono text-xs">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1 font-bold">
                <Cat className="size-3.5" aria-hidden />
                Kompyutah
              </span>
              <span className="hidden sm:inline">|</span>
              <span>
                CPU: <strong>{desktop.cpu}</strong> (4 vCPU)
              </span>
              <span>
                RAM: <strong>{desktop.ram}</strong>/16GB
              </span>
              <span className="hidden md:inline">
                Display: <strong>:99</strong>
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1 rounded border border-current px-2 py-0.5 font-bold">
                {desktop.status}
                {desktop.status === "Agent: RUNNING" ? (
                  <Zap className="size-3" aria-hidden />
                ) : null}
              </span>
              <span>{clock}</span>
            </div>
          </div>

          <div className="relative grid flex-1 grid-cols-1 items-start gap-5 p-4 sm:p-6 lg:grid-cols-12">
            <div
              className="pointer-events-none absolute z-30 transition-all duration-700 ease-in-out"
              style={{
                top: `${desktop.cursorTop}%`,
                left: `${desktop.cursorLeft}%`,
              }}
            >
              <svg
                className="paper-fill charcoal-stroke h-8 w-8 stroke-current drop-shadow"
                viewBox="0 0 32 32"
                strokeWidth="2.5"
              >
                <path d="M4 3 L12 26 L16 17 L25 13 Z" strokeLinejoin="round" />
              </svg>
              <span className="sketch-box -mt-2 ml-4 inline-block px-2 py-0.5 font-mono text-[11px] font-bold">
                kompyutah-bot
              </span>
            </div>

            <div className="flex flex-wrap gap-3 lg:col-span-2 lg:flex-col">
              <WindowButton
                label="terminal.sh"
                icon={Terminal}
                windowId="terminal"
                onFocus={focusWindow}
              />
              <WindowButton
                label="chromium"
                icon={Globe}
                windowId="browser"
                onFocus={focusWindow}
              />
              <WindowButton
                label="workspace/"
                icon={Folder}
                windowId="files"
                onFocus={focusWindow}
              />
            </div>

            <div
              data-window
              data-raised={desktop.focus === "terminal"}
              className="sketch-box overflow-hidden p-0 lg:col-span-5"
            >
              <div className="os-chrome flex items-center justify-between border-b-2 border-current px-3 py-1.5 font-mono text-xs">
                <span className="font-bold">bash — agent_terminal.sh</span>
                <div className="flex gap-1.5">
                  <span>_</span>
                  <span>□</span>
                  <span>×</span>
                </div>
              </div>
              <div
                ref={termRef}
                className="h-64 space-y-1.5 overflow-y-auto p-3.5 font-mono text-xs leading-relaxed"
              >
                {desktop.lines.map((line) => (
                  <TerminalLine key={line.id} line={line} />
                ))}
              </div>
            </div>

            <div className="space-y-4 lg:col-span-5">
              <div
                data-window
                data-raised={desktop.focus === "browser"}
                className="sketch-box overflow-hidden p-0"
              >
                <div className="os-chrome flex items-center justify-between border-b-2 border-current px-3 py-1.5 font-mono text-xs">
                  <span className="font-bold">chromium-gui — :99</span>
                  <span className="max-w-[160px] truncate rounded border border-current px-2 py-0.5 text-[10px]">
                    {desktop.browserUrl}
                  </span>
                </div>
                <div className="hatch-pattern flex h-40 flex-col items-center justify-center p-4 text-center">
                  <BrowserView pane={desktop.browser} />
                </div>
              </div>

              <div
                data-window
                data-raised={desktop.focus === "files"}
                className="sketch-box p-3.5"
              >
                <div className="mb-2 flex items-center justify-between font-mono text-xs">
                  <span className="inline-flex items-center gap-1 font-bold">
                    <Folder className="size-3.5" aria-hidden />
                    /home/agent/workspace/
                  </span>
                  <span className="font-bold">{desktop.progress}%</span>
                </div>
                <div className="mb-2.5 h-4 w-full rounded-full border-2 border-current p-0.5">
                  <div
                    className="h-full rounded-full bg-current transition-all duration-300"
                    style={{ width: `${desktop.progress}%` }}
                  />
                </div>
                <div className="flex flex-wrap gap-2 font-mono text-[11px]">
                  {desktop.files.map((file) => (
                    <span
                      key={file.id}
                      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 ${file.emphasis ? "border-2 border-current font-bold" : "border-current"}`}
                    >
                      <FileGlyph icon={file.icon} />
                      {file.label}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between border-t-2 border-current px-4 py-2 font-mono text-xs">
            <span>WebRTC Stream: 60fps • Latency: 18ms</span>
            <button
              type="button"
              className="font-bold underline hover:no-underline"
              onClick={reset}
            >
              [reset_snapshot()]
            </button>
          </div>
        </div>
      </div>
    </section>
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

function WindowButton({
  icon: Icon,
  label,
  windowId,
  onFocus,
}: {
  icon: LucideIcon
  label: string
  windowId: WindowId
  onFocus: (id: WindowId) => void
}) {
  return (
    <button
      type="button"
      className="sketch-btn flex w-24 flex-col items-center justify-center p-2.5 text-center"
      onClick={() => onFocus(windowId)}
    >
      <Icon className="size-6" aria-hidden />
      <span className="mt-1 font-mono text-[11px] font-bold">{label}</span>
    </button>
  )
}

function TerminalLine({ line }: { line: TermLine }) {
  if (line.kind === "shell") {
    return (
      <p>
        <span className="font-bold">$</span> {line.text}
      </p>
    )
  }
  if (line.kind === "user") {
    return (
      <p>
        <span className="font-bold">{line.lead}</span> {line.text}
        {line.blink ? <span className="cursor-blink">█</span> : null}
      </p>
    )
  }
  const tone =
    line.kind === "dim"
      ? "opacity-70"
      : line.kind === "strong"
        ? "font-bold"
        : ""
  return <p className={tone}>{line.text}</p>
}

function BrowserView({ pane }: { pane: BrowserPane }) {
  if (pane.kind === "ready") {
    return (
      <>
        <p className="font-sketch text-lg font-bold">GUI Viewport Ready</p>
        <p className="mt-1 font-mono text-xs opacity-75">
          Full DOM + Pixel Vision Enabled
        </p>
      </>
    )
  }
  if (pane.kind === "stories") {
    return (
      <div className="w-full space-y-1 text-left font-mono text-[11px]">
        <p className="border-b border-current pb-1 font-bold">{pane.heading}</p>
        {pane.rows.map((row) => (
          <p key={row}>{row}</p>
        ))}
      </div>
    )
  }
  if (pane.kind === "verified") {
    return (
      <div className="rounded border-2 border-current bg-[var(--bg-paper)] p-2">
        <p className="font-sketch text-base font-bold">{pane.title}</p>
        <p className="font-mono text-[10px]">{pane.detail}</p>
      </div>
    )
  }
  return (
    <div className="font-mono text-xs">
      <p className="text-sm font-bold">{pane.status}</p>
      <p className="mt-1 opacity-75">{pane.detail}</p>
    </div>
  )
}
