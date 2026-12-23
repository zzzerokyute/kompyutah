import { mkdir, open, rename, rm, stat } from "node:fs/promises"
import { join } from "node:path"

import { microsandboxHomeVolumeName } from "./address"
import { isNotFound, sandboxHome } from "./recover-disk"
import { DesktopRuntimeError, type DesktopCommandResult } from "./types"

export const GUEST_HOME_ARCHIVE = "/tmp/kompyutah-home-mig.tar.gz"

// On SIGTERM Chrome drops the cookies of the last 30 s, which it has not saved yet. A close over CDP saves them.
const CLOSE_CHROME_JS = [
  'fetch("http://127.0.0.1:9222/json/version")',
  ".then((r) => r.json())",
  ".then((v) => {",
  "const ws = new WebSocket(v.webSocketDebuggerUrl);",
  'ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: "Browser.close" }));',
  "ws.onmessage = ws.onclose = () => process.exit(0);",
  "ws.onerror = () => process.exit(1);",
  "})",
].join(" ")

const STOP_CHROME = [
  'SUDO=""',
  'if [ "$(id -u)" -ne 0 ]; then SUDO="sudo -n"; fi',
  // The brackets keep the pattern from matching the shell that carries this script.
  "CHROME='[u]ser-data-dir=[^ ]*/[.]config/chromium'",
  "stop_chrome() {",
  // Chrome's helper processes match too, and site data is lost if they get the signal before the browser process.
  `  timeout 5 node -e '${CLOSE_CHROME_JS}' >/dev/null 2>&1 || $SUDO pkill -TERM -o -f "$CHROME" || return 0`,
  "  for _ in $(seq 1 100); do",
  '    pgrep -f "$CHROME" >/dev/null || return 0',
  "    sleep 0.1",
  "  done",
  '  $SUDO pkill -KILL -f "$CHROME" || true',
  "  sleep 0.5",
  "}",
].join("\n")

const PACK_HOME_PY = String.raw`
import filecmp, os, subprocess, sys, tempfile

AGENT, ROOT, ARCHIVE = b"/home/agent", b"/root", sys.argv[1]
CHROME = b".config/chromium/"
SKIP = {
    b".cache",
    b".npm/_cacache",
    b".bun/install/cache",
    b".local/share/pnpm/store",
    b".local/share/mise/downloads",
    b".local/share/mise/shims",
    b".migrated-from-root",
}
CHROME_SKIP = {
    b"Cache", b"Code Cache", b"GPUCache", b"ShaderCache", b"GrShaderCache",
    b"GraphiteDawnCache", b"DawnGraphiteCache", b"DawnWebGPUCache",
    b"GPUPersistentCache", b"component_crx_cache",
    b"SingletonLock", b"SingletonCookie", b"SingletonSocket",
}
SHIPPED = {
    b".config/openbox/rc.xml": "/usr/share/kompyutah/openbox/rc.xml",
    b".config/openbox/menu.xml": "/usr/share/kompyutah/openbox/menu.xml",
    b".config/mise/config.toml": "/usr/share/kompyutah/mise/config.toml",
}

def skipped(rel):
    return rel in SKIP or (rel.startswith(CHROME) and os.path.basename(rel) in CHROME_SKIP)

def shipped(base, rel):
    source = SHIPPED.get(rel)
    if not source or not os.path.exists(source):
        return False
    with open(source, "rb") as a, open(os.path.join(base, rel), "rb") as b:
        return a.read() == b.read().replace(b"kompyutah-ink", b"kompyutah-paper")

def stop(error):
    raise error

def user_entries(base):
    entries = {}
    for folder, dirs, files in os.walk(base, onerror=stop):
        inside = os.path.relpath(folder, base)
        prefix = b"" if inside == b"." else inside + b"/"
        dirs[:] = [d for d in dirs if not skipped(prefix + d)]
        for name in dirs:
            entries[prefix + name] = not os.path.islink(os.path.join(folder, name))
        for name in files:
            if not skipped(prefix + name):
                entries[prefix + name] = False
        dirs[:] = [d for d in dirs if not os.path.ismount(os.path.join(folder, d))]
    # Files the image shipped sit on its read-only layer, which records no birth time.
    births = subprocess.run(
        ["xargs", "-0", "-r", "stat", "--printf", "%W %n\\0", "--"],
        input=b"\0".join(entries), cwd=base, stdout=subprocess.PIPE,
    ).stdout
    born = {}
    for line in births.split(b"\0"):
        if line:
            when, rel = line.split(b" ", 1)
            born[rel] = int(when) > 0
    return {
        rel: is_dir
        for rel, is_dir in entries.items()
        if born.get(rel, True)
        and os.path.lexists(os.path.join(base, rel))
        and (is_dir or not shipped(base, rel))
    }

def same(rel):
    a, b = os.path.join(AGENT, rel), os.path.join(ROOT, rel)
    if os.path.islink(a) or os.path.islink(b):
        return os.path.islink(a) and os.path.islink(b) and os.readlink(a) == os.readlink(b)
    return os.path.isfile(a) and os.path.isfile(b) and filecmp.cmp(a, b, shallow=False)

agent, root = user_entries(AGENT), user_entries(ROOT)
two_profiles = any(rel.startswith(CHROME) for rel in agent)

def blocked(rel, is_dir):
    if two_profiles and rel.startswith(CHROME):
        return True
    if not is_dir and rel in agent:
        return True
    parts = rel.split(b"/")
    return any(agent.get(b"/".join(parts[:n])) is False for n in range(1, len(parts) + 1))

moved, aside = [], []
for rel, is_dir in root.items():
    if not blocked(rel, is_dir):
        moved.append(rel)
    elif rel not in agent or not same(rel):
        aside.append(b"./" + rel)
if not agent and not moved and not aside:
    print("no-archive")
    sys.exit(0)

target = "from-root"
while target.encode() in agent or target.encode() in root:
    target += "-1"
with tempfile.TemporaryDirectory() as lists:
    args = ["tar", "-czf", ARCHIVE, "--no-recursion", "--null", "--transform", "s,^\\./,%s/,S" % target]
    for label, base, names in (("agent", AGENT, agent), ("moved", ROOT, moved), ("aside", ROOT, aside)):
        path = os.path.join(lists, label)
        with open(path, "wb") as out:
            out.write(b"".join(name + b"\0" for name in names))
        args += ["-C", os.fsdecode(base), "-T", path]
    status = subprocess.run(args).returncode
# GNU tar exits 1 when a file changed while it was read, which a running program can cause.
if status > 1:
    sys.exit(status)
if subprocess.run(["gzip", "-t", ARCHIVE]).returncode:
    sys.exit("The desktop home archive is damaged")
print("from-root %d" % len(aside))
print("has-archive %d" % os.path.getsize(ARCHIVE))
`

export const PACK_HOME_SCRIPT = [
  "set -e",
  STOP_CHROME,
  "trap '[ $? -eq 0 ] || kompyutah-ensure-browser || true' EXIT",
  "stop_chrome",
  `$SUDO rm -f ${GUEST_HOME_ARCHIVE}`,
  `$SUDO python3 - ${GUEST_HOME_ARCHIVE} <<'KOMPYUTAH_PACK'`,
  PACK_HOME_PY.trim(),
  "KOMPYUTAH_PACK",
].join("\n")

export function extractHomeScript(input: { keepExisting: boolean }): string {
  const tarFlags = input.keepExisting ? " --backup=numbered" : ""
  return [
    "set -e",
    STOP_CHROME,
    "PROFILE=/home/agent/.config/chromium",
    'ASIDE="$PROFILE.before-upgrade-$(date +%s)"',
    "trap 'kompyutah-ensure-browser || true' EXIT",
    "stop_chrome",
    'if [ -e "$PROFILE" ]; then $SUDO mv "$PROFILE" "$ASIDE"; fi',
    `$SUDO tar -xzf ${GUEST_HOME_ARCHIVE} -C /home/agent --no-same-owner${tarFlags}`,
    'if [ ! -e "$PROFILE" ] && [ -e "$ASIDE" ]; then $SUDO mv "$ASIDE" "$PROFILE"; fi',
    ...(input.keepExisting ? [] : ['$SUDO rm -rf "$PROFILE".before-upgrade-*']),
    "$SUDO chown -R agent:agent /home/agent",
    `$SUDO rm -f ${GUEST_HOME_ARCHIVE}`,
    "mise reshim || true",
    "/usr/local/bin/kompyutah-theme apply || true",
  ].join("\n")
}

export type PendingHomeArchive = {
  path: string
  exists(): Promise<boolean>
  stage(copy: (path: string) => Promise<void>, size: number): Promise<void>
  commit(): Promise<void>
  discard(): Promise<void>
  clear(): Promise<void>
}

export type HomeUpgradeOps = {
  pending: PendingHomeArchive
  needsPack: boolean
  pack: () => Promise<DesktopCommandResult>
  copyToHost: (path: string) => Promise<void>
  stopOld: () => Promise<void>
  removeOld: () => Promise<void>
  bootNew: () => Promise<void>
  extract: (path: string) => Promise<DesktopCommandResult>
}

export function pendingHomeArchive(
  desktopId: string,
  root = sandboxHome()
): PendingHomeArchive {
  const dir = join(root, "upgrades")
  const path = join(dir, `${microsandboxHomeVolumeName(desktopId)}.tar.gz`)
  const staged = `${path}.tmp`
  return {
    path,
    async exists() {
      try {
        await stat(path)
        return true
      } catch (error) {
        if (isNotFound(error)) return false
        throw error
      }
    },
    async stage(copy, size) {
      await mkdir(dir, { recursive: true, mode: 0o700 })
      await rm(staged, { force: true })
      try {
        await copy(staged)
        const file = await open(staged, "r+")
        try {
          if ((await file.stat()).size !== size) {
            throw backupFailed("Desktop home archive was not copied in full")
          }
          await file.chmod(0o600)
          await file.sync()
        } finally {
          await file.close()
        }
      } catch (error) {
        await rm(staged, { force: true })
        throw error
      }
    },
    commit: () => rename(staged, path),
    discard: () => rm(staged, { force: true }),
    clear: () => rm(path, { force: true }),
  }
}

function backupFailed(detail: string): DesktopRuntimeError {
  return new DesktopRuntimeError(
    detail || "Failed to archive existing desktop home",
    502,
    "MSB_UPGRADE_BACKUP_FAILED"
  )
}

async function packHome(ops: HomeUpgradeOps): Promise<boolean> {
  const pack = await ops.pack()
  if (pack.exitCode !== 0) throw backupFailed(pack.stderr)
  if (/^no-archive$/m.test(pack.stdout)) return false
  const size = Number(/^has-archive\s+(\d+)$/m.exec(pack.stdout)?.[1])
  await ops.pending.stage(ops.copyToHost, size)
  return true
}

export async function runHomeUpgrade(ops: HomeUpgradeOps): Promise<void> {
  const packed = ops.needsPack ? await packHome(ops) : false
  try {
    await ops.stopOld()
  } catch (error) {
    if (packed) await ops.pending.discard()
    throw error
  }
  if (packed) await ops.pending.commit()
  const restore = packed || (await ops.pending.exists())
  await ops.removeOld()
  await ops.bootNew()
  if (!restore) return
  const extracted = await ops.extract(ops.pending.path)
  if (extracted.exitCode !== 0) {
    throw new DesktopRuntimeError(
      extracted.stderr || "Failed to restore the desktop home",
      502,
      "MSB_UPGRADE_RESTORE_FAILED"
    )
  }
  await ops.pending.clear()
}
