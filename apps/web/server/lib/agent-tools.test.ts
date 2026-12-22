import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"

import type * as AgentToolsModule from "./agent-tools"

const {
  BROWSER_CDP_URL,
  buildBrowserCommand,
  buildClipboardSetCommand,
  buildFindCommand,
  buildOpenCommand,
  buildUiCommand,
  buildWindowCommand,
  findSucceeded,
  formatFindOutput,
  openAuditSummary,
  resolveDesktopPathExpr,
  shellQuote,
  validateShellCommandForMise,
  warmBrowser,
} = (await import(
  new URL("./agent-tools.ts", import.meta.url).href
)) as typeof AgentToolsModule

const PREFIX = `/usr/local/bin/kompyutah-ensure-browser && agent-browser --cdp '${BROWSER_CDP_URL}'`

test("shellQuote escapes single quotes, command substitutions, backticks, and newlines", () => {
  assert.equal(shellQuote("plain"), "'plain'")
  assert.equal(
    shellQuote("it's $(rm -rf /) `id`\nnext"),
    "'it'\\''s $(rm -rf /) `id`\nnext'"
  )
})

test("buildBrowserCommand handles read-only actions with requireWriteControl=false", () => {
  const snap = buildBrowserCommand({ action: "snapshot" })
  assert.equal(snap.requireWriteControl, false)
  assert.equal(snap.command, `${PREFIX} snapshot -i`)

  const snapFull = buildBrowserCommand({
    action: "snapshot",
    interactive: false,
    compact: true,
    json: true,
  })
  assert.equal(snapFull.requireWriteControl, false)
  assert.equal(snapFull.command, `${PREFIX} snapshot --compact --json`)

  const tabs = buildBrowserCommand({ action: "tabs", json: true })
  assert.equal(tabs.requireWriteControl, false)
  assert.equal(tabs.command, `${PREFIX} tab list --json`)

  const getUrl = buildBrowserCommand({ action: "get", kind: "url" })
  assert.equal(getUrl.requireWriteControl, false)
  assert.equal(getUrl.command, `${PREFIX} get url`)

  const getText = buildBrowserCommand({
    action: "get",
    kind: "text",
    ref: "@e3",
    json: true,
  })
  assert.equal(getText.requireWriteControl, false)
  assert.equal(getText.command, `${PREFIX} get text '@e3' --json`)
})

test("buildBrowserCommand handles mutating actions with requireWriteControl=true", () => {
  const opened = buildBrowserCommand({
    action: "open",
    url: "https://example.com/login?next=/app",
  })
  assert.equal(opened.requireWriteControl, true)
  assert.equal(
    opened.command,
    `${PREFIX} open 'https://example.com/login?next=/app'`
  )

  const clicked = buildBrowserCommand({ action: "click", ref: "@e1" })
  assert.equal(clicked.requireWriteControl, true)
  assert.equal(clicked.command, `${PREFIX} click '@e1'`)

  const filled = buildBrowserCommand({
    action: "fill",
    ref: "@e2",
    text: "super-secret-password",
  })
  assert.equal(filled.requireWriteControl, true)
  assert.equal(filled.command, `${PREFIX} fill '@e2' 'super-secret-password'`)
  assert.equal(filled.summary.includes("super-secret-password"), false)

  const typed = buildBrowserCommand({
    action: "type",
    ref: "@e2",
    text: "hello",
  })
  assert.equal(typed.requireWriteControl, true)
  assert.equal(typed.command, `${PREFIX} type '@e2' 'hello'`)

  const pressed = buildBrowserCommand({ action: "press", key: "Enter" })
  assert.equal(pressed.requireWriteControl, true)
  assert.equal(pressed.command, `${PREFIX} press 'Enter'`)
  assert.equal(pressed.summary, "browser press (5 characters)")

  const secretPress = buildBrowserCommand({
    action: "press",
    key: "correct-horse-battery",
  })
  assert.equal(secretPress.summary.includes("correct-horse-battery"), false)

  const scrolled = buildBrowserCommand({
    action: "scroll",
    direction: "down",
    pixels: 600,
  })
  assert.equal(scrolled.requireWriteControl, true)
  assert.equal(scrolled.command, `${PREFIX} scroll down 600`)

  const waitMs = buildBrowserCommand({ action: "wait", waitMs: 1500 })
  assert.equal(waitMs.requireWriteControl, true)
  assert.equal(waitMs.command, `${PREFIX} wait 1500`)

  const waitTarget = buildBrowserCommand({ action: "wait", target: "@e4" })
  assert.equal(waitTarget.requireWriteControl, true)
  assert.equal(waitTarget.command, `${PREFIX} wait '@e4'`)

  const tabNew = buildBrowserCommand({
    action: "tab_new",
    url: "about:blank",
  })
  assert.equal(tabNew.requireWriteControl, true)
  assert.equal(tabNew.command, `${PREFIX} tab new 'about:blank'`)

  const tabSwitch = buildBrowserCommand({ action: "tab_switch", tabIndex: 1 })
  assert.equal(tabSwitch.requireWriteControl, true)
  assert.equal(tabSwitch.command, `${PREFIX} tab 1`)

  const tabClose = buildBrowserCommand({ action: "tab_close", tabIndex: 1 })
  assert.equal(tabClose.requireWriteControl, true)
  assert.equal(tabClose.command, `${PREFIX} tab close 1`)

  assert.equal(
    buildBrowserCommand({ action: "back" }).command,
    `${PREFIX} back`
  )
  assert.equal(
    buildBrowserCommand({ action: "forward" }).command,
    `${PREFIX} forward`
  )
  assert.equal(
    buildBrowserCommand({ action: "reload" }).command,
    `${PREFIX} reload`
  )
})

test("buildBrowserCommand rejects disallowed URL schemes and missing inputs", () => {
  assert.throws(
    () => buildBrowserCommand({ action: "open", url: "file:///etc/passwd" }),
    /http:\/\/, https:\/\/, or about:/
  )
  assert.throws(
    () => buildBrowserCommand({ action: "open", url: "javascript:alert(1)" }),
    /http:\/\/, https:\/\/, or about:/
  )
  assert.throws(
    () => buildBrowserCommand({ action: "tab_new", url: "file:///etc/hosts" }),
    /http:\/\/, https:\/\/, or about:/
  )
  assert.throws(
    () => buildBrowserCommand({ action: "get", kind: "text" }),
    /ref is required/
  )
})

test("buildUiCommand handles read-only actions with requireWriteControl=false", () => {
  const status = buildUiCommand({ action: "status" })
  assert.equal(status.requireWriteControl, false)
  assert.equal(status.command, "agent-desktop status")

  const apps = buildUiCommand({ action: "list_apps" })
  assert.equal(apps.requireWriteControl, false)
  assert.equal(apps.command, "agent-desktop list-apps")

  const windows = buildUiCommand({ action: "list_windows", app: "Chromium" })
  assert.equal(windows.requireWriteControl, false)
  assert.equal(windows.command, "agent-desktop list-windows --app 'Chromium'")

  const snapshot = buildUiCommand({
    action: "snapshot",
    app: "Chromium",
    windowId: "w1",
    root: "@s1:e0",
    interactive: true,
    compact: true,
  })
  assert.equal(snapshot.requireWriteControl, false)
  assert.equal(
    snapshot.command,
    "agent-desktop snapshot --app 'Chromium' --window-id 'w1' --root '@s1:e0' -i --compact"
  )

  const find = buildUiCommand({
    action: "find",
    app: "xterm",
    role: "button",
    name: "OK",
  })
  assert.equal(find.requireWriteControl, false)
  assert.equal(
    find.command,
    "agent-desktop find --app 'xterm' --role 'button' --name 'OK'"
  )

  const getProp = buildUiCommand({
    action: "get",
    ref: "@s1:e5",
    property: "bounds",
  })
  assert.equal(getProp.requireWriteControl, false)
  assert.equal(getProp.command, "agent-desktop get '@s1:e5' bounds")
})

test("buildUiCommand handles mutating actions, --stdin piping, and --headed", () => {
  const click = buildUiCommand({ action: "click", ref: "@s1:e2" })
  assert.equal(click.requireWriteControl, true)
  assert.equal(click.command, "agent-desktop click '@s1:e2'")

  const headedClick = buildUiCommand({
    action: "click",
    ref: "@s1:e2",
    headed: true,
  })
  assert.equal(headedClick.command, "agent-desktop --headed click '@s1:e2'")

  const dbl = buildUiCommand({ action: "double_click", ref: "@s1:e2" })
  assert.equal(dbl.requireWriteControl, true)
  assert.equal(dbl.command, "agent-desktop --headed double-click '@s1:e2'")

  const right = buildUiCommand({
    action: "right_click",
    ref: "@s1:e2",
    headed: true,
  })
  assert.equal(right.command, "agent-desktop --headed right-click '@s1:e2'")

  const typed = buildUiCommand({
    action: "type",
    ref: "@s1:e4",
    text: "my-secret-token",
    headed: true,
  })
  assert.equal(typed.requireWriteControl, true)
  assert.equal(
    typed.command,
    "printf %s 'my-secret-token' | agent-desktop --headed type '@s1:e4' --stdin"
  )
  assert.equal(typed.summary.includes("my-secret-token"), false)

  const pressedKeys = buildUiCommand({
    action: "press",
    keys: "my-secret-token",
  })
  assert.equal(pressedKeys.summary.includes("my-secret-token"), false)
  assert.equal(pressedKeys.summary, "ui press (15 characters)")

  const setVal = buildUiCommand({
    action: "set_value",
    ref: "@s1:e4",
    text: "line1\nline2",
  })
  assert.equal(setVal.requireWriteControl, true)
  assert.equal(
    setVal.command,
    "printf %s 'line1\nline2' | agent-desktop set-value '@s1:e4' --stdin"
  )

  assert.equal(
    buildUiCommand({ action: "clear", ref: "@s1:e4" }).command,
    "agent-desktop clear '@s1:e4'"
  )
  assert.equal(
    buildUiCommand({ action: "press", keys: "Ctrl+s" }).command,
    "agent-desktop press 'Ctrl+s'"
  )
  assert.equal(
    buildUiCommand({ action: "focus", ref: "@s1:e4" }).command,
    "agent-desktop focus '@s1:e4'"
  )
  assert.equal(
    buildUiCommand({ action: "focus_window", windowId: "w42" }).command,
    "agent-desktop focus-window --window-id 'w42'"
  )
  assert.equal(
    buildUiCommand({ action: "launch", app: "xterm" }).command,
    "agent-desktop launch 'xterm'"
  )
  assert.equal(
    buildUiCommand({ action: "close_app", app: "xterm" }).command,
    "agent-desktop close-app 'xterm'"
  )
})

test("validateShellCommandForMise blocks legacy/system package managers and allows mise workflows", () => {
  for (const blocked of [
    "apt install -y glow",
    "sudo apt-get update && sudo apt-get install -y jq",
    "echo ok; dpkg -i pkg.deb",
    "brew install glow",
    "nvm install 24",
    "fnm use 22",
    "volta install node@24",
  ]) {
    const res = validateShellCommandForMise(blocked)
    assert.equal(res.ok, false, `Expected blocked for: ${blocked}`)
    if (!res.ok) {
      assert.match(res.message, /mise/i)
    }
  }

  for (const allowed of [
    "mise use -g glow",
    "mise install",
    "pnpm install && bun test",
    "glow README.md",
    'echo "use mise instead of apt"',
    "apt-cache policy nodejs",
  ]) {
    const res = validateShellCommandForMise(allowed)
    assert.equal(res.ok, true, `Expected allowed for: ${allowed}`)
  }
})

function withStubs(
  stubs: Record<string, string>,
  run: (env: NodeJS.ProcessEnv) => void
) {
  const dir = mkdtempSync(join(tmpdir(), "agent-tools-"))
  try {
    for (const [name, body] of Object.entries(stubs)) {
      const file = join(dir, name)
      writeFileSync(file, `#!/bin/sh\n${body}\n`)
      chmodSync(file, 0o755)
    }
    run({ PATH: `${dir}:/usr/bin:/bin`, HOME: dir, NODE_ENV: "test" })
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

test("desktop_find file search runs whichever of fd or fdfind is installed", () => {
  const command = buildFindCommand({
    query: "it's a report",
    kind: "files",
    maxResults: 7,
    targetExpr: resolveDesktopPathExpr(undefined, "$HOME/workspace"),
  })
  withStubs({ fdfind: 'printf "%s|" "$@"' }, (env) => {
    const ran = spawnSync("bash", ["-c", command], { env, encoding: "utf8" })
    assert.equal(ran.status, 0, ran.stderr)
    assert.equal(
      ran.stdout,
      `--max-results|7|--|it's a report|${env.HOME}/workspace|`
    )
  })
})

test("desktop_find content search bounds its output and keeps matches on partial errors", () => {
  const command = buildFindCommand({
    query: "needle",
    kind: "content",
    maxResults: 2,
    targetExpr: "'/srv/data'",
  })
  withStubs({ rg: 'printf "%s|" "$@"' }, (env) => {
    const ran = spawnSync("bash", ["-c", command], { env, encoding: "utf8" })
    assert.equal(ran.status, 0, ran.stderr)
    assert.equal(
      ran.stdout,
      "-n|--max-count|2|--max-columns|400|--max-columns-preview|--|needle|/srv/data|"
    )
  })

  assert.equal(
    formatFindOutput("a:1:x\nb:1:x\nc:1:x\nd:1:x\n", 2),
    "a:1:x\nb:1:x\n(2 more results not shown. Narrow the query or path.)"
  )
  assert.equal(formatFindOutput("a:1:x\n", 2), "a:1:x")
  assert.equal(formatFindOutput("", 2), "No matches found.")

  const result = (exitCode: number, stdout: string, stderr: string) =>
    findSucceeded("content", { exitCode, stdout, stderr })
  assert.equal(result(0, "a:1:x\n", ""), true)
  assert.equal(result(1, "", ""), true)
  assert.equal(result(2, "a:1:x\n", "rg: /root: Permission denied"), true)
  assert.equal(result(2, "", "rg: regex parse error"), false)
  assert.equal(
    findSucceeded("files", { exitCode: 1, stdout: "", stderr: "" }),
    false
  )
})

test("desktop_clipboard set returns even though the clipboard holder keeps running", () => {
  const command = buildClipboardSetCommand("it's\ncopied")
  const holder =
    'cat > "$HOME/copied"; (sleep 4; echo late; echo late >&2) & exit 0'
  withStubs({ xclip: holder }, (env) => {
    const ran = spawnSync("bash", ["-c", command], {
      env,
      encoding: "utf8",
      timeout: 2000,
    })
    assert.equal(ran.error, undefined)
    assert.equal(ran.status, 0, ran.stderr)
    const copied = spawnSync("cat", [join(env.HOME ?? "", "copied")], {
      encoding: "utf8",
    })
    assert.equal(copied.stdout, "it's\ncopied")
  })
})

test("desktop_open refuses a path that does not exist and opens the ones that do", () => {
  const stubs = {
    setsid: 'shift; exec "$@"',
    "xdg-open": 'printf "%s" "$1" > "$HOME/opened"',
  }
  withStubs(stubs, (env) => {
    const home = env.HOME ?? ""
    const open = (target: string) => {
      rmSync(join(home, "opened"), { force: true })
      const ran = spawnSync("bash", ["-c", buildOpenCommand(target)], {
        env,
        encoding: "utf8",
      })
      const opened = spawnSync("cat", [join(home, "opened")], {
        encoding: "utf8",
      }).stdout
      return { status: ran.status, stderr: ran.stderr, opened }
    }
    mkdirSync(join(home, "workspace"))
    const report = join(home, "workspace", "it's a report.txt")
    writeFileSync(report, "x")

    for (const target of [
      "it's a report.txt",
      "~/workspace/it's a report.txt",
      report,
      `file://${encodeURI(report)}`,
    ]) {
      assert.deepEqual(open(target), { status: 0, stderr: "", opened: report })
    }
    for (const target of ["missing.txt", "file:///missing.txt"]) {
      const ran = open(target)
      assert.equal(ran.status, 1)
      assert.match(ran.stderr, /^No such file or directory: \/.*missing\.txt$/m)
      assert.equal(ran.opened, "")
    }
    for (const url of ["https://example.com/a?b=c#d", "mailto:a@example.com"]) {
      assert.deepEqual(open(url), { status: 0, stderr: "", opened: url })
    }
  })
})

test("the desktop_open audit entry keeps the place and drops what can hold a token", () => {
  assert.equal(
    openAuditSummary("https://user:pw@example.com:8443/reset?token=t1#t2"),
    "open https://example.com:8443/reset"
  )
  assert.equal(
    openAuditSummary("mailto:a@example.com?body=t1"),
    "open mailto:a@example.com"
  )
  assert.equal(openAuditSummary("https://[bad?token=t1"), "open url")
  assert.equal(openAuditSummary("notes/what?.md"), "open notes/what?.md")
})

test("desktop_window maximize twice leaves the window maximized", () => {
  const wmctrl = `state="$HOME/state"
case "$*" in
  *add,maximized_vert,maximized_horz*) echo max > "$state" ;;
  *toggle,*) if [ -e "$state" ]; then rm "$state"; else echo max > "$state"; fi ;;
esac`
  for (const [id, title] of [
    ["0x01", undefined] as const,
    [undefined, "Files"] as const,
  ]) {
    withStubs({ wmctrl }, (env) => {
      const command = buildWindowCommand("maximize", id, title)
      for (let press = 0; press < 2; press += 1) {
        const ran = spawnSync("bash", ["-c", command], {
          env,
          encoding: "utf8",
        })
        assert.equal(ran.status, 0, ran.stderr)
      }
      const state = spawnSync("cat", [join(env.HOME ?? "", "state")], {
        encoding: "utf8",
      })
      assert.equal(state.stdout, "max\n")
    })
  }
})

test("a browser warm-up that fails or times out tells the agent to retry with the same approval", async () => {
  const seen: Array<[string, number]> = []
  const ready = await warmBrowser(async (command, timeoutMs) => {
    seen.push([command, timeoutMs])
    return { exitCode: 0 }
  })
  assert.equal(ready, null)
  assert.deepEqual(seen, [["/usr/local/bin/kompyutah-ensure-browser", 30_000]])

  for (const run of [
    async () => ({ exitCode: 1 }),
    async () => {
      throw new Error("timed out")
    },
  ]) {
    const message = await warmBrowser(run)
    assert.match(message ?? "", /no approval was used/)
    assert.match(message ?? "", /same arguments/)
  }
})
