export const BROWSER_CDP_URL = "http://127.0.0.1:9222"

const ENSURE_BROWSER_CMD = "/usr/local/bin/kompyutah-ensure-browser"

export function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`
}

export function resolveDesktopPathExpr(
  path: string | undefined,
  fallback: string
): string {
  if (!path) return fallback
  if (path === "~") return "$HOME"
  if (path.startsWith("~/")) return `$HOME/${shellQuote(path.slice(2))}`
  if (path.startsWith("/")) return shellQuote(path)
  return `$HOME/workspace/${shellQuote(path)}`
}

// xclip -i forks a selection holder that inherits stdout and stderr, so the
// exec only ends once both are redirected.
export function buildClipboardSetCommand(text: string): string {
  const encoded = shellQuote(Buffer.from(text, "utf8").toString("base64"))
  return `printf '%s' ${encoded} | base64 -d | DISPLAY=:99 xclip -i -selection clipboard >/dev/null 2>&1`
}

const URL_TARGET = /^(?:[a-z][a-z0-9+.-]*:\/\/|(?:about|mailto|tel):)/i

function openTargetPath(target: string): string | null {
  if (!URL_TARGET.test(target)) return target
  if (!/^file:/i.test(target)) return null
  try {
    return decodeURIComponent(new URL(target).pathname)
  } catch {
    return target
  }
}

export function buildOpenCommand(target: string): string {
  const path = openTargetPath(target)
  if (path === null) {
    return `DISPLAY=:99 setsid -f xdg-open ${shellQuote(target)} >/dev/null 2>&1`
  }
  return [
    `target=${resolveDesktopPathExpr(path, "$HOME")}`,
    `if [ ! -e "$target" ]; then echo "No such file or directory: $target" >&2; exit 1; fi`,
    `DISPLAY=:99 setsid -f xdg-open "$target" >/dev/null 2>&1`,
  ].join("\n")
}

export function openAuditSummary(target: string): string {
  if (!URL_TARGET.test(target)) return `open ${truncatePreview(target, 200)}`
  if (!URL.canParse(target)) return "open url"
  const { protocol, host, pathname } = new URL(target)
  const place = host ? `//${host}` : ""
  return `open ${truncatePreview(`${protocol}${place}${pathname}`, 200)}`
}

const BROWSER_WARMUP_MS = 30_000

export async function warmBrowser(
  run: (command: string, timeoutMs: number) => Promise<{ exitCode: number }>
): Promise<string | null> {
  const ready = await run(ENSURE_BROWSER_CMD, BROWSER_WARMUP_MS).then(
    (result) => result.exitCode === 0,
    () => false
  )
  return ready
    ? null
    : "The desktop browser did not become ready in time. Nothing was filled and no approval was used. Check the desktop, then call this tool again with the same arguments."
}

export type WindowAction = "list" | "focus" | "minimize" | "maximize" | "close"

export function buildWindowCommand(
  action: WindowAction,
  windowId?: string,
  title?: string
): string {
  if (action === "list") return "DISPLAY=:99 wmctrl -l -p"
  if (windowId) {
    const id = shellQuote(windowId)
    switch (action) {
      case "focus":
        return `DISPLAY=:99 wmctrl -i -a ${id}`
      case "minimize":
        return `DISPLAY=:99 xdotool windowminimize ${id}`
      case "maximize":
        return `DISPLAY=:99 wmctrl -i -r ${id} -b add,maximized_vert,maximized_horz`
      case "close":
        return `DISPLAY=:99 wmctrl -i -c ${id}`
    }
  }
  const name = shellQuote(title ?? "")
  switch (action) {
    case "focus":
      return `DISPLAY=:99 wmctrl -a ${name}`
    case "minimize":
      return `DISPLAY=:99 xdotool search --name ${name} windowminimize`
    case "maximize":
      return `DISPLAY=:99 wmctrl -r ${name} -b add,maximized_vert,maximized_horz`
    case "close":
      return `DISPLAY=:99 wmctrl -c ${name}`
  }
}

export type FindKind = "content" | "files"

export function buildFindCommand(input: {
  query: string
  kind: FindKind
  maxResults: number
  targetExpr: string
}): string {
  const query = shellQuote(input.query)
  return input.kind === "files"
    ? `"$(command -v fd || command -v fdfind)" --max-results ${input.maxResults} -- ${query} ${input.targetExpr}`
    : `rg -n --max-count ${input.maxResults} --max-columns 400 --max-columns-preview -- ${query} ${input.targetExpr}`
}

export function findSucceeded(
  kind: FindKind,
  result: { exitCode: number; stdout: string; stderr: string }
): boolean {
  if (result.exitCode === 0) return true
  if (kind !== "content") return false
  if (result.exitCode === 1) return !result.stderr
  return result.exitCode === 2 && result.stdout.trim().length > 0
}

export function formatFindOutput(stdout: string, maxResults: number): string {
  const lines = stdout.split("\n").filter((line) => line.length > 0)
  if (lines.length === 0) return "No matches found."
  if (lines.length <= maxResults) return lines.join("\n")
  return `${lines.slice(0, maxResults).join("\n")}\n(${lines.length - maxResults} more results not shown. Narrow the query or path.)`
}

const DISALLOWED_PKG_MANAGER_PATTERN =
  /(?:^|[;&|\n]\s*)(?:sudo\s+)?(apt(?:-get)?|dpkg|brew|nvm|fnm|volta)(?=$|[\s;&|])/i

/** Enforce `mise` instead of system or legacy version/package managers in desktop_shell. */
export function validateShellCommandForMise(
  command: string
): { ok: true } | { ok: false; message: string } {
  const match = DISALLOWED_PKG_MANAGER_PATTERN.exec(command)
  if (!match) {
    return { ok: true }
  }
  const blockedTool = match[1].toLowerCase()
  return {
    ok: false,
    message: `Blocked '${blockedTool}': mise is enforced for dev environments and CLI tools on this desktop. Use 'mise use -g <tool>' (for example: 'mise use -g glow') or edit ~/.config/mise/config.toml and run 'mise install'. Pre-installed tools include node@24, pnpm, bun, glow, uv, and ripgrep.`,
  }
}

export type BuiltAgentCommand = {
  command: string
  summary: string
  requireWriteControl: boolean
}

export type BrowserAction =
  | "snapshot"
  | "tabs"
  | "get"
  | "open"
  | "click"
  | "fill"
  | "type"
  | "press"
  | "scroll"
  | "wait"
  | "tab_new"
  | "tab_switch"
  | "tab_close"
  | "back"
  | "forward"
  | "reload"

export type BrowserGetKind = "url" | "title" | "text" | "html" | "value" | "box"

export type ScrollDirection = "up" | "down" | "left" | "right"

export type BrowserToolInput = {
  action: BrowserAction
  url?: string
  ref?: string
  text?: string
  key?: string
  kind?: BrowserGetKind
  direction?: ScrollDirection
  pixels?: number
  waitMs?: number
  target?: string
  tabIndex?: number
  interactive?: boolean
  compact?: boolean
  json?: boolean
}

export type UiAction =
  | "status"
  | "list_apps"
  | "list_windows"
  | "snapshot"
  | "find"
  | "get"
  | "click"
  | "double_click"
  | "right_click"
  | "type"
  | "set_value"
  | "clear"
  | "press"
  | "focus"
  | "focus_window"
  | "launch"
  | "close_app"

export type UiGetProperty =
  | "text"
  | "value"
  | "title"
  | "bounds"
  | "role"
  | "states"

export type UiToolInput = {
  action: UiAction
  app?: string
  windowId?: string
  root?: string
  ref?: string
  role?: string
  name?: string
  text?: string
  property?: UiGetProperty
  keys?: string
  interactive?: boolean
  compact?: boolean
  headed?: boolean
}

function requireNonEmpty(value: string | undefined, field: string): string {
  const trimmed = value?.trim()
  if (!trimmed) {
    throw new Error(`${field} is required for this action`)
  }
  return trimmed
}

function validateBrowserUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim()
  if (!trimmed) {
    throw new Error("url is required")
  }
  if (/[\r\n\0]/.test(trimmed)) {
    throw new Error("url contains invalid control characters")
  }
  const lower = trimmed.toLowerCase()
  if (
    !lower.startsWith("http://") &&
    !lower.startsWith("https://") &&
    !lower.startsWith("about:")
  ) {
    throw new Error("url must start with http://, https://, or about:")
  }
  return trimmed
}

function truncatePreview(value: string, maxLength = 48): string {
  return value.length > maxLength ? `${value.slice(0, maxLength)}…` : value
}

function browserCommand(args: string[]): string {
  return `${ENSURE_BROWSER_CMD} && agent-browser --cdp ${shellQuote(BROWSER_CDP_URL)} ${args.join(" ")}`
}

export function buildBrowserCommand(
  input: BrowserToolInput
): BuiltAgentCommand {
  switch (input.action) {
    case "snapshot": {
      const args = ["snapshot"]
      if (input.interactive !== false) args.push("-i")
      if (input.compact) args.push("--compact")
      if (input.json) args.push("--json")
      return {
        command: browserCommand(args),
        summary: "browser snapshot",
        requireWriteControl: false,
      }
    }

    case "tabs": {
      const args = ["tab", "list"]
      if (input.json) args.push("--json")
      return {
        command: browserCommand(args),
        summary: "browser list tabs",
        requireWriteControl: false,
      }
    }

    case "get": {
      const kind = input.kind
      if (!kind) {
        throw new Error("kind is required for action 'get'")
      }
      const args = ["get", kind]
      let refLabel = ""
      if (
        kind === "text" ||
        kind === "html" ||
        kind === "value" ||
        kind === "box"
      ) {
        const ref = requireNonEmpty(input.ref, "ref")
        args.push(shellQuote(ref))
        refLabel = ` ${ref}`
      }
      if (input.json) args.push("--json")
      return {
        command: browserCommand(args),
        summary: `browser get ${kind}${refLabel}`,
        requireWriteControl: false,
      }
    }

    case "open": {
      const url = validateBrowserUrl(requireNonEmpty(input.url, "url"))
      return {
        command: browserCommand(["open", shellQuote(url)]),
        summary: `browser open ${truncatePreview(url)}`,
        requireWriteControl: true,
      }
    }

    case "click": {
      const ref = requireNonEmpty(input.ref, "ref")
      return {
        command: browserCommand(["click", shellQuote(ref)]),
        summary: `browser click ${ref}`,
        requireWriteControl: true,
      }
    }

    case "fill": {
      const ref = requireNonEmpty(input.ref, "ref")
      if (input.text === undefined) {
        throw new Error("text is required for action 'fill'")
      }
      return {
        command: browserCommand([
          "fill",
          shellQuote(ref),
          shellQuote(input.text),
        ]),
        summary: `browser fill ${ref} (${input.text.length} chars)`,
        requireWriteControl: true,
      }
    }

    case "type": {
      const ref = requireNonEmpty(input.ref, "ref")
      if (input.text === undefined) {
        throw new Error("text is required for action 'type'")
      }
      return {
        command: browserCommand([
          "type",
          shellQuote(ref),
          shellQuote(input.text),
        ]),
        summary: `browser type ${ref} (${input.text.length} chars)`,
        requireWriteControl: true,
      }
    }

    case "press": {
      const key = requireNonEmpty(input.key, "key")
      return {
        command: browserCommand(["press", shellQuote(key)]),
        summary: `browser press (${key.length} characters)`,
        requireWriteControl: true,
      }
    }

    case "scroll": {
      const direction = input.direction
      if (!direction) {
        throw new Error("direction is required for action 'scroll'")
      }
      const args = ["scroll", direction]
      if (input.pixels !== undefined) {
        if (!Number.isInteger(input.pixels) || input.pixels <= 0) {
          throw new Error("pixels must be a positive integer")
        }
        args.push(String(input.pixels))
      }
      return {
        command: browserCommand(args),
        summary:
          input.pixels !== undefined
            ? `browser scroll ${direction} ${input.pixels}px`
            : `browser scroll ${direction}`,
        requireWriteControl: true,
      }
    }

    case "wait": {
      if (input.waitMs !== undefined) {
        if (!Number.isInteger(input.waitMs) || input.waitMs <= 0) {
          throw new Error("waitMs must be a positive integer")
        }
        return {
          command: browserCommand(["wait", String(input.waitMs)]),
          summary: `browser wait ${input.waitMs}ms`,
          requireWriteControl: true,
        }
      }
      const target = input.target?.trim() || input.ref?.trim()
      if (!target) {
        throw new Error("waitMs, target, or ref is required for action 'wait'")
      }
      return {
        command: browserCommand(["wait", shellQuote(target)]),
        summary: `browser wait ${truncatePreview(target, 32)}`,
        requireWriteControl: true,
      }
    }

    case "tab_new": {
      const args = ["tab", "new"]
      let label = ""
      if (input.url?.trim()) {
        const url = validateBrowserUrl(input.url)
        args.push(shellQuote(url))
        label = ` ${truncatePreview(url)}`
      }
      return {
        command: browserCommand(args),
        summary: `browser new tab${label}`,
        requireWriteControl: true,
      }
    }

    case "tab_switch": {
      if (
        input.tabIndex === undefined ||
        !Number.isInteger(input.tabIndex) ||
        input.tabIndex < 0
      ) {
        throw new Error(
          "tabIndex (non-negative integer) is required for 'tab_switch'"
        )
      }
      return {
        command: browserCommand(["tab", String(input.tabIndex)]),
        summary: `browser switch tab ${input.tabIndex}`,
        requireWriteControl: true,
      }
    }

    case "tab_close": {
      const args = ["tab", "close"]
      if (input.tabIndex !== undefined) {
        if (!Number.isInteger(input.tabIndex) || input.tabIndex < 0) {
          throw new Error("tabIndex must be a non-negative integer")
        }
        args.push(String(input.tabIndex))
      }
      return {
        command: browserCommand(args),
        summary:
          input.tabIndex !== undefined
            ? `browser close tab ${input.tabIndex}`
            : "browser close current tab",
        requireWriteControl: true,
      }
    }

    case "back":
      return {
        command: browserCommand(["back"]),
        summary: "browser back",
        requireWriteControl: true,
      }

    case "forward":
      return {
        command: browserCommand(["forward"]),
        summary: "browser forward",
        requireWriteControl: true,
      }

    case "reload":
      return {
        command: browserCommand(["reload"]),
        summary: "browser reload",
        requireWriteControl: true,
      }
  }
}

function uiCommand(args: string[]): string {
  return `agent-desktop ${args.join(" ")}`
}

export function buildUiCommand(input: UiToolInput): BuiltAgentCommand {
  switch (input.action) {
    case "status":
      return {
        command: uiCommand(["status"]),
        summary: "ui status",
        requireWriteControl: false,
      }

    case "list_apps":
      return {
        command: uiCommand(["list-apps"]),
        summary: "ui list apps",
        requireWriteControl: false,
      }

    case "list_windows": {
      const args = ["list-windows"]
      if (input.app?.trim()) {
        args.push("--app", shellQuote(input.app.trim()))
      }
      return {
        command: uiCommand(args),
        summary: input.app?.trim()
          ? `ui list windows (${truncatePreview(input.app.trim(), 24)})`
          : "ui list windows",
        requireWriteControl: false,
      }
    }

    case "snapshot": {
      const args = ["snapshot"]
      if (input.app?.trim()) args.push("--app", shellQuote(input.app.trim()))
      if (input.windowId?.trim()) {
        args.push("--window-id", shellQuote(input.windowId.trim()))
      }
      if (input.root?.trim()) args.push("--root", shellQuote(input.root.trim()))
      if (input.interactive) args.push("-i")
      if (input.compact) args.push("--compact")
      return {
        command: uiCommand(args),
        summary: input.app?.trim()
          ? `ui snapshot (${truncatePreview(input.app.trim(), 24)})`
          : "ui snapshot",
        requireWriteControl: false,
      }
    }

    case "find": {
      const args = ["find"]
      if (input.app?.trim()) args.push("--app", shellQuote(input.app.trim()))
      if (input.role?.trim()) args.push("--role", shellQuote(input.role.trim()))
      if (input.name?.trim()) args.push("--name", shellQuote(input.name.trim()))
      if (input.text?.trim()) args.push("--text", shellQuote(input.text.trim()))
      if (!input.role?.trim() && !input.name?.trim() && !input.text?.trim()) {
        throw new Error(
          "at least one of role, name, or text is required for action 'find'"
        )
      }
      return {
        command: uiCommand(args),
        summary: "ui find elements",
        requireWriteControl: false,
      }
    }

    case "get": {
      const ref = requireNonEmpty(input.ref, "ref")
      const args = ["get", shellQuote(ref)]
      if (input.property) args.push(input.property)
      return {
        command: uiCommand(args),
        summary: input.property
          ? `ui get ${input.property} ${ref}`
          : `ui get ${ref}`,
        requireWriteControl: false,
      }
    }

    case "click": {
      const ref = requireNonEmpty(input.ref, "ref")
      const args = input.headed
        ? ["--headed", "click", shellQuote(ref)]
        : ["click", shellQuote(ref)]
      return {
        command: uiCommand(args),
        summary: `ui click ${ref}${input.headed ? " (headed)" : ""}`,
        requireWriteControl: true,
      }
    }

    case "double_click": {
      const ref = requireNonEmpty(input.ref, "ref")
      return {
        command: uiCommand(["--headed", "double-click", shellQuote(ref)]),
        summary: `ui double-click ${ref}`,
        requireWriteControl: true,
      }
    }

    case "right_click": {
      const ref = requireNonEmpty(input.ref, "ref")
      const args = input.headed
        ? ["--headed", "right-click", shellQuote(ref)]
        : ["right-click", shellQuote(ref)]
      return {
        command: uiCommand(args),
        summary: `ui right-click ${ref}${input.headed ? " (headed)" : ""}`,
        requireWriteControl: true,
      }
    }

    case "type": {
      const ref = requireNonEmpty(input.ref, "ref")
      if (input.text === undefined) {
        throw new Error("text is required for action 'type'")
      }
      const args = input.headed
        ? ["--headed", "type", shellQuote(ref), "--stdin"]
        : ["type", shellQuote(ref), "--stdin"]
      return {
        command: `printf %s ${shellQuote(input.text)} | ${uiCommand(args)}`,
        summary: `ui type ${ref} (${input.text.length} chars)`,
        requireWriteControl: true,
      }
    }

    case "set_value": {
      const ref = requireNonEmpty(input.ref, "ref")
      if (input.text === undefined) {
        throw new Error("text is required for action 'set_value'")
      }
      return {
        command: `printf %s ${shellQuote(input.text)} | ${uiCommand([
          "set-value",
          shellQuote(ref),
          "--stdin",
        ])}`,
        summary: `ui set_value ${ref} (${input.text.length} chars)`,
        requireWriteControl: true,
      }
    }

    case "clear": {
      const ref = requireNonEmpty(input.ref, "ref")
      return {
        command: uiCommand(["clear", shellQuote(ref)]),
        summary: `ui clear ${ref}`,
        requireWriteControl: true,
      }
    }

    case "press": {
      const keys = requireNonEmpty(input.keys, "keys")
      return {
        command: uiCommand(["press", shellQuote(keys)]),
        summary: `ui press (${keys.length} characters)`,
        requireWriteControl: true,
      }
    }

    case "focus": {
      const ref = requireNonEmpty(input.ref, "ref")
      return {
        command: uiCommand(["focus", shellQuote(ref)]),
        summary: `ui focus ${ref}`,
        requireWriteControl: true,
      }
    }

    case "focus_window": {
      const windowId = requireNonEmpty(input.windowId, "windowId")
      return {
        command: uiCommand([
          "focus-window",
          "--window-id",
          shellQuote(windowId),
        ]),
        summary: `ui focus window ${truncatePreview(windowId, 24)}`,
        requireWriteControl: true,
      }
    }

    case "launch": {
      const app = requireNonEmpty(input.app, "app")
      return {
        command: uiCommand(["launch", shellQuote(app)]),
        summary: `ui launch ${truncatePreview(app, 32)}`,
        requireWriteControl: true,
      }
    }

    case "close_app": {
      const app = requireNonEmpty(input.app, "app")
      return {
        command: uiCommand(["close-app", shellQuote(app)]),
        summary: `ui close ${truncatePreview(app, 32)}`,
        requireWriteControl: true,
      }
    }
  }
}
