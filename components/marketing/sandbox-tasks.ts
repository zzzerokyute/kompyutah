export type WindowId = "terminal" | "browser" | "files"

export type TermLine =
  | { id: string; kind: "dim" | "plain" | "strong"; text: string }
  | { id: string; kind: "shell"; text: string }
  | { id: string; kind: "user"; lead: string; text: string; blink?: boolean }

export type BrowserPane =
  | { kind: "ready" }
  | { kind: "stories"; heading: string; rows: string[] }
  | { kind: "verified"; title: string; detail: string }
  | { kind: "health"; status: string; detail: string }

export type FileIcon = "file" | "code" | "note" | "image" | "package"

export type FileChip = {
  id: string
  label: string
  icon: FileIcon
  emphasis: boolean
}

export type AgentStatus = "Agent: IDLE" | "Agent: RUNNING" | "Agent: DONE"

export type DesktopState = {
  prompt: string
  status: AgentStatus
  cpu: string
  ram: string
  progress: number
  cursorTop: number
  cursorLeft: number
  focus: WindowId | null
  browserUrl: string
  browser: BrowserPane
  files: FileChip[]
  lines: TermLine[]
}

export type DesktopPatch = {
  prompt?: string
  status?: AgentStatus
  cpu?: string
  ram?: string
  progress?: number
  cursorTop?: number
  cursorLeft?: number
  focus?: WindowId | null
  browserUrl?: string
  browser?: BrowserPane
  lines?: TermLine[]
  appendLines?: TermLine[]
  files?: FileChip[]
  addFiles?: FileChip[]
}

export type SandboxStep = {
  id: string
  atMs: number
  patch: DesktopPatch
}

export type SandboxTask = {
  id: string
  name: string
  steps: SandboxStep[]
}

const promptLead = "agent@kompyutah:~$"

const baseFiles: FileChip[] = [
  { id: "readme", label: "README.md", icon: "file", emphasis: false },
  { id: "loop", label: "agent_loop.py", icon: "code", emphasis: false },
]

export const idleDesktop: DesktopState = {
  prompt: "Select a task to watch the agent operate...",
  status: "Agent: IDLE",
  cpu: "4%",
  ram: "1.8GB",
  progress: 0,
  cursorTop: 45,
  cursorLeft: 48,
  focus: null,
  browserUrl: "about:blank",
  browser: { kind: "ready" },
  files: baseFiles,
  lines: [
    {
      id: "boot-note",
      kind: "dim",
      text: "# Kompyutah Sandbox initialized (Ubuntu 24.04 X11)",
    },
    { id: "whoami", kind: "user", lead: promptLead, text: "whoami" },
    { id: "whoami-out", kind: "plain", text: "autonomous_operator" },
    {
      id: "wait",
      kind: "user",
      lead: promptLead,
      text: "waiting for instructions...",
      blink: true,
    },
  ],
}

export const restoredDesktop: DesktopState = {
  ...idleDesktop,
  lines: [
    {
      id: "restored",
      kind: "dim",
      text: "# Snapshot restored to clean state (140ms)",
    },
    {
      id: "wait",
      kind: "user",
      lead: promptLead,
      text: "waiting for instructions...",
      blink: true,
    },
  ],
}

function received(taskName: string): TermLine {
  return {
    id: `${taskName}-received`,
    kind: "dim",
    text: `# Task received: "${taskName}"`,
  }
}

function running(
  taskName: string
): Pick<DesktopPatch, "prompt" | "status" | "cpu" | "ram" | "progress"> {
  return {
    prompt: `"${taskName}"`,
    status: "Agent: RUNNING",
    cpu: "68%",
    ram: "4.2GB",
    progress: 10,
  }
}

export const sandboxTasks: SandboxTask[] = [
  {
    id: "hn",
    name: "Scrape & summarize HN",
    steps: [
      {
        id: "hn-start",
        atMs: 0,
        patch: {
          ...running("Scrape & summarize HN"),
          cursorTop: 30,
          cursorLeft: 62,
          focus: "browser",
          lines: [
            received("Scrape & summarize HN"),
            {
              id: "hn-chrome",
              kind: "shell",
              text: "chromium --display=:99 https://news.ycombinator.com &",
            },
          ],
        },
      },
      {
        id: "hn-read",
        atMs: 900,
        patch: {
          browserUrl: "https://news.ycombinator.com",
          browser: {
            kind: "stories",
            heading: "Hacker News (Live GUI Render)",
            rows: [
              "1. Firecracker microVMs for AI Desktops (412 pts)",
              "2. Why Sketchbook UI is taking over dev tools (289 pts)",
              "3. Show HN: Kompyutah X11 Sandbox (198 pts)",
            ],
          },
          progress: 45,
          cursorTop: 55,
          cursorLeft: 32,
          focus: "terminal",
          appendLines: [
            {
              id: "hn-vision",
              kind: "plain",
              text: "> Vision model detected 30 stories on screen.",
            },
            {
              id: "hn-sum",
              kind: "shell",
              text: "python3 summarize.py --top 3 > hn_digest.md",
            },
          ],
        },
      },
      {
        id: "hn-files",
        atMs: 1900,
        patch: {
          progress: 85,
          cursorTop: 72,
          cursorLeft: 68,
          focus: "files",
          appendLines: [
            {
              id: "hn-extracted",
              kind: "plain",
              text: "✓ Extracted & summarized top threads in 1.4s",
            },
          ],
        },
      },
      {
        id: "hn-done",
        atMs: 2800,
        patch: {
          progress: 100,
          status: "Agent: DONE",
          cpu: "6%",
          addFiles: [
            {
              id: "hn-digest",
              label: "hn_digest.md",
              icon: "note",
              emphasis: true,
            },
          ],
          appendLines: [
            {
              id: "hn-complete",
              kind: "strong",
              text: "✓ Task completed. Snapshot saved.",
            },
          ],
        },
      },
    ],
  },
  {
    id: "css",
    name: "Fix broken CSS & screenshot",
    steps: [
      {
        id: "css-start",
        atMs: 0,
        patch: {
          ...running("Fix broken CSS & screenshot"),
          cursorTop: 48,
          cursorLeft: 28,
          focus: "terminal",
          lines: [
            received("Fix broken CSS & screenshot"),
            {
              id: "css-branch",
              kind: "shell",
              text: "git checkout -b fix/navbar-overflow",
            },
          ],
        },
      },
      {
        id: "css-patch",
        atMs: 1000,
        patch: {
          progress: 40,
          cursorTop: 28,
          cursorLeft: 65,
          focus: "browser",
          browserUrl: "http://localhost:3000",
          browser: {
            kind: "verified",
            title: "✓ Layout Verified (0 Overflow)",
            detail: "Captured 1920x1080 PNG screenshot",
          },
          appendLines: [
            {
              id: "css-inspect",
              kind: "plain",
              text: "> Inspecting computed styles in Chromium :99...",
            },
            {
              id: "css-flex",
              kind: "plain",
              text: "> Patched flex-wrap on .hero-container",
            },
          ],
        },
      },
      {
        id: "css-done",
        atMs: 2300,
        patch: {
          progress: 100,
          status: "Agent: DONE",
          cpu: "5%",
          cursorTop: 74,
          cursorLeft: 65,
          focus: "files",
          addFiles: [
            {
              id: "css-png",
              label: "fixed_ui.png",
              icon: "image",
              emphasis: true,
            },
          ],
          appendLines: [
            {
              id: "css-pr",
              kind: "strong",
              text: "✓ PR #42 opened with visual diff attached.",
            },
          ],
        },
      },
    ],
  },
  {
    id: "deploy",
    name: "Deploy staging container",
    steps: [
      {
        id: "deploy-start",
        atMs: 0,
        patch: {
          ...running("Deploy staging container"),
          cursorTop: 52,
          cursorLeft: 30,
          focus: "terminal",
          lines: [
            received("Deploy staging container"),
            {
              id: "deploy-build",
              kind: "shell",
              text: "docker build -t kompyutah-worker:staging .",
            },
          ],
        },
      },
      {
        id: "deploy-layers",
        atMs: 950,
        patch: {
          progress: 50,
          cursorTop: 30,
          cursorLeft: 66,
          appendLines: [
            {
              id: "deploy-l1",
              kind: "plain",
              text: "[1/3] Layer cached: ubuntu-x11-base",
            },
            {
              id: "deploy-l2",
              kind: "plain",
              text: "[2/3] Installing playwright + chromium binaries...",
            },
          ],
        },
      },
      {
        id: "deploy-done",
        atMs: 2300,
        patch: {
          progress: 100,
          status: "Agent: DONE",
          cpu: "8%",
          browserUrl: "https://staging.kompyutah.dev/health",
          browser: {
            kind: "health",
            status: '{"status": "healthy", "vm_boot_ms": 342}',
            detail: "All 12 smoke tests passed ✓",
          },
          addFiles: [
            {
              id: "deploy-log",
              label: "deploy.log",
              icon: "package",
              emphasis: true,
            },
          ],
          appendLines: [
            {
              id: "deploy-live",
              kind: "strong",
              text: "✓ Staging container live at :8080",
            },
          ],
        },
      },
    ],
  },
]

export function taskByName(name: string): SandboxTask {
  return sandboxTasks.find((task) => task.name === name) ?? sandboxTasks[2]
}

export function applyPatch(
  state: DesktopState,
  patch: DesktopPatch
): DesktopState {
  const lines =
    patch.lines ??
    (patch.appendLines ? [...state.lines, ...patch.appendLines] : state.lines)
  const files =
    patch.files ??
    (patch.addFiles ? [...state.files, ...patch.addFiles] : state.files)
  const next: DesktopState = { ...state, lines, files }
  if (patch.prompt !== undefined) next.prompt = patch.prompt
  if (patch.status !== undefined) next.status = patch.status
  if (patch.cpu !== undefined) next.cpu = patch.cpu
  if (patch.ram !== undefined) next.ram = patch.ram
  if (patch.progress !== undefined) next.progress = patch.progress
  if (patch.cursorTop !== undefined) next.cursorTop = patch.cursorTop
  if (patch.cursorLeft !== undefined) next.cursorLeft = patch.cursorLeft
  if (patch.focus !== undefined) next.focus = patch.focus
  if (patch.browserUrl !== undefined) next.browserUrl = patch.browserUrl
  if (patch.browser !== undefined) next.browser = patch.browser
  return next
}
