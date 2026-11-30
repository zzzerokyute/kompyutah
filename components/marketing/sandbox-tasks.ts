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

export type AgentStatus = "idle" | "running" | "done"

export type DesktopState = {
  prompt: string
  status: AgentStatus
  progress: number
  cursorTop: number
  cursorLeft: number
  focus: WindowId | null
  browserUrl: string
  browser: BrowserPane
  files: FileChip[]
  lines: TermLine[]
  lastTool: string
  auditLog: string[]
}

export type DesktopPatch = {
  prompt?: string
  status?: AgentStatus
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
  lastTool?: string
  appendAudit?: string[]
}

export type SandboxStep = {
  id: string
  atMs: number
  patch: DesktopPatch
}

export type SandboxTask = {
  id: string
  name: string
  label: string
  steps: SandboxStep[]
}

const promptLead = "you@kompyutah:~$"

const baseFiles: FileChip[] = [
  { id: "memory", label: "memory.md", icon: "note", emphasis: false },
  { id: "cookies", label: "cookies.db", icon: "package", emphasis: false },
  { id: "notes-dir", label: "notes/", icon: "file", emphasis: false },
]

export const idleDesktop: DesktopState = {
  prompt: "ready for mcp instructions",
  status: "idle",
  progress: 0,
  cursorTop: 46,
  cursorLeft: 50,
  focus: null,
  browserUrl: "about:blank",
  browser: { kind: "ready" },
  files: baseFiles,
  lastTool: "mcp.session.attach(display=:99)",
  auditLog: ["09:12:04 mcp.session.attach(display=:99)"],
  lines: [
    {
      id: "boot-note",
      kind: "dim",
      text: "# persistent desktop resumed · logins & workspace intact",
    },
    { id: "whoami", kind: "user", lead: promptLead, text: "ls ~/notes" },
    {
      id: "whoami-out",
      kind: "plain",
      text: "sprint-links.md  bookmarks.json",
    },
    {
      id: "wait",
      kind: "user",
      lead: promptLead,
      text: "waiting for mcp call...",
      blink: true,
    },
  ],
}

export const restoredDesktop: DesktopState = {
  ...idleDesktop,
  lastTool: "vnc.snapshot.restore(checkpoint=clean)",
  auditLog: ["09:12:00 vnc.snapshot.restore(checkpoint=clean)"],
  lines: [
    {
      id: "restored",
      kind: "dim",
      text: "# snapshot restored · working memory kept",
    },
    {
      id: "wait",
      kind: "user",
      lead: promptLead,
      text: "waiting for mcp call...",
      blink: true,
    },
  ],
}

function received(taskName: string): TermLine {
  return {
    id: `${taskName}-received`,
    kind: "dim",
    text: `# mcp request: "${taskName}"`,
  }
}

export const sandboxTasks: SandboxTask[] = [
  {
    id: "research",
    name: "Research & save notes",
    label: "1. research & save notes",
    steps: [
      {
        id: "research-start",
        atMs: 0,
        patch: {
          prompt: "research & save notes",
          status: "running",
          progress: 18,
          cursorTop: 32,
          cursorLeft: 62,
          focus: "browser",
          lastTool: 'mcp.browser.open("https://news.ycombinator.com")',
          appendAudit: ['mcp.browser.open("https://news.ycombinator.com")'],
          lines: [
            received("Research & save notes"),
            {
              id: "res-open",
              kind: "shell",
              text: 'mcp.browser.open("https://news.ycombinator.com")',
            },
          ],
        },
      },
      {
        id: "research-read",
        atMs: 850,
        patch: {
          browserUrl: "https://news.ycombinator.com",
          browser: {
            kind: "stories",
            heading: "Hacker News — signed-in session",
            rows: [
              "1. Why persistent desktops beat stateless sandboxes (412 pts)",
              "2. One MCP endpoint for GUI + shell workflows (289 pts)",
              "3. Watching agents work live over browser VNC (198 pts)",
            ],
          },
          progress: 55,
          cursorTop: 52,
          cursorLeft: 32,
          focus: "terminal",
          lastTool: 'mcp.fs.write("/home/you/notes/morning-digest.md")',
          appendAudit: ['mcp.fs.write("/home/you/notes/morning-digest.md")'],
          appendLines: [
            {
              id: "res-scan",
              kind: "plain",
              text: "> captured top 3 threads from active chromium tab",
            },
            {
              id: "res-write",
              kind: "shell",
              text: "cat > /home/you/notes/morning-digest.md",
            },
          ],
        },
      },
      {
        id: "research-done",
        atMs: 1850,
        patch: {
          progress: 100,
          status: "done",
          cursorTop: 74,
          cursorLeft: 68,
          focus: "files",
          lastTool: "mcp.screenshot() · saved morning-digest.md",
          appendAudit: ["mcp.screenshot() · ok"],
          addFiles: [
            {
              id: "morning-digest",
              label: "morning-digest.md",
              icon: "note",
              emphasis: true,
            },
          ],
          appendLines: [
            {
              id: "res-complete",
              kind: "strong",
              text: "✓ saved /home/you/notes/morning-digest.md (persists on disk)",
            },
          ],
        },
      },
    ],
  },
  {
    id: "layout",
    name: "Fix layout & capture diff",
    label: "2. fix layout & capture diff",
    steps: [
      {
        id: "layout-start",
        atMs: 0,
        patch: {
          prompt: "fix layout & capture diff",
          status: "running",
          progress: 20,
          cursorTop: 48,
          cursorLeft: 28,
          focus: "terminal",
          lastTool: 'mcp.shell.exec("git status && pnpm dev")',
          appendAudit: ['mcp.shell.exec("git status && pnpm dev")'],
          lines: [
            received("Fix layout & capture diff"),
            {
              id: "lay-git",
              kind: "shell",
              text: "git checkout -b fix/header-wrap",
            },
          ],
        },
      },
      {
        id: "layout-browser",
        atMs: 900,
        patch: {
          progress: 60,
          cursorTop: 30,
          cursorLeft: 66,
          focus: "browser",
          browserUrl: "http://localhost:3000",
          browser: {
            kind: "verified",
            title: "✓ 0px horizontal overflow",
            detail: "verified across 1440px and 390px viewports",
          },
          lastTool: "mcp.browser.click(412, 184)",
          appendAudit: ["mcp.browser.click(412, 184)"],
          appendLines: [
            {
              id: "lay-check",
              kind: "plain",
              text: "> patched flex-wrap on nav container",
            },
            {
              id: "lay-shot",
              kind: "shell",
              text: "mcp.screenshot --out ~/workspace/after-fix.png",
            },
          ],
        },
      },
      {
        id: "layout-done",
        atMs: 1950,
        patch: {
          progress: 100,
          status: "done",
          cursorTop: 74,
          cursorLeft: 66,
          focus: "files",
          lastTool: "mcp.fs.save(after-fix.png)",
          appendAudit: ["mcp.fs.save(after-fix.png)"],
          addFiles: [
            {
              id: "after-fix",
              label: "after-fix.png",
              icon: "image",
              emphasis: true,
            },
          ],
          appendLines: [
            {
              id: "lay-done",
              kind: "strong",
              text: "✓ visual diff saved to /home/you/workspace/after-fix.png",
            },
          ],
        },
      },
    ],
  },
  {
    id: "staging",
    name: "Check staging deploy",
    label: "3. check staging deploy",
    steps: [
      {
        id: "stg-start",
        atMs: 0,
        patch: {
          prompt: "check staging deploy",
          status: "running",
          progress: 22,
          cursorTop: 50,
          cursorLeft: 30,
          focus: "terminal",
          lastTool: 'mcp.shell.exec("curl -s https://staging.app/health")',
          appendAudit: ['mcp.shell.exec("curl -s https://staging.app/health")'],
          lines: [
            received("Check staging deploy"),
            {
              id: "stg-curl",
              kind: "shell",
              text: "curl -s https://staging.app/health | jq",
            },
          ],
        },
      },
      {
        id: "stg-verify",
        atMs: 900,
        patch: {
          progress: 65,
          cursorTop: 31,
          cursorLeft: 64,
          focus: "browser",
          browserUrl: "https://staging.app/health",
          browser: {
            kind: "health",
            status: '{"status":"ok","session":"persistent","vnc":"ready"}',
            detail: "signed-in session intact · 4/4 checks passed",
          },
          lastTool: "mcp.browser.verify(status=200)",
          appendAudit: ["mcp.browser.verify(status=200)"],
          appendLines: [
            {
              id: "stg-ok",
              kind: "plain",
              text: "> staging responds 200 OK · auth cookies valid",
            },
          ],
        },
      },
      {
        id: "stg-done",
        atMs: 1900,
        patch: {
          progress: 100,
          status: "done",
          cursorTop: 74,
          cursorLeft: 64,
          focus: "files",
          lastTool: "mcp.audit.flush(deploy-report.log)",
          appendAudit: ["mcp.audit.flush(deploy-report.log)"],
          addFiles: [
            {
              id: "deploy-log",
              label: "deploy-report.log",
              icon: "package",
              emphasis: true,
            },
          ],
          appendLines: [
            {
              id: "stg-complete",
              kind: "strong",
              text: "✓ audit trail appended to deploy-report.log",
            },
          ],
        },
      },
    ],
  },
]

export function taskByName(name: string): SandboxTask {
  return sandboxTasks.find((task) => task.name === name) ?? sandboxTasks[0]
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
  const auditLog = patch.appendAudit
    ? [...state.auditLog, ...patch.appendAudit].slice(-6)
    : state.auditLog

  const next: DesktopState = { ...state, lines, files, auditLog }
  if (patch.prompt !== undefined) next.prompt = patch.prompt
  if (patch.status !== undefined) next.status = patch.status
  if (patch.progress !== undefined) next.progress = patch.progress
  if (patch.cursorTop !== undefined) next.cursorTop = patch.cursorTop
  if (patch.cursorLeft !== undefined) next.cursorLeft = patch.cursorLeft
  if (patch.focus !== undefined) next.focus = patch.focus
  if (patch.browserUrl !== undefined) next.browserUrl = patch.browserUrl
  if (patch.browser !== undefined) next.browser = patch.browser
  if (patch.lastTool !== undefined) next.lastTool = patch.lastTool
  return next
}
