import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"

import { microsandboxHomeVolumeName } from "./address"
import { isNotFound, sandboxHome } from "./recover-disk"
import { DesktopRuntimeError, type DesktopCommandResult } from "./types"

export const GUEST_HOME_ARCHIVE = "/tmp/kompyutah-home-mig.tar.gz"

const HOME_DIRS =
  "workspace notes .config/chromium .local/share/mise .config/mise .config/kompyutah"

export const PACK_HOME_SCRIPT = [
  "set -e",
  `rm -f ${GUEST_HOME_ARCHIVE}`,
  'SRC=""',
  "for base in /root /home/agent; do",
  `  for sub in ${HOME_DIRS}; do`,
  '    if [ -d "$base/$sub" ] && [ -n "$(ls -A "$base/$sub" 2>/dev/null)" ]; then',
  '      SRC="$base"',
  "      break 2",
  "    fi",
  "  done",
  "done",
  'if [ -z "$SRC" ]; then echo no-archive; exit 0; fi',
  'DIRS=""',
  `for sub in ${HOME_DIRS}; do`,
  '  if [ -d "$SRC/$sub" ]; then DIRS="$DIRS $sub"; fi',
  "done",
  "STATUS=0",
  `tar -czf ${GUEST_HOME_ARCHIVE} -C "$SRC" $DIRS || STATUS=$?`,
  // GNU tar exits 1 when a file changed while it was read, which a running Chromium causes.
  'if [ "$STATUS" -gt 1 ]; then exit "$STATUS"; fi',
  `gzip -t ${GUEST_HOME_ARCHIVE}`,
  `echo "has-archive $(wc -c < ${GUEST_HOME_ARCHIVE})"`,
].join("\n")

export const EXTRACT_HOME_SCRIPT = [
  "set -e",
  "if command -v sudo >/dev/null 2>&1 && sudo -n true 2>/dev/null; then",
  `  sudo tar -xzf ${GUEST_HOME_ARCHIVE} -C /home/agent --no-same-owner`,
  "  sudo chown -R agent:agent /home/agent",
  `  sudo rm -f ${GUEST_HOME_ARCHIVE}`,
  "else",
  `  tar -xzf ${GUEST_HOME_ARCHIVE} -C /home/agent --no-same-owner`,
  `  rm -f ${GUEST_HOME_ARCHIVE}`,
  "fi",
  "/usr/local/bin/kompyutah-theme apply || true",
].join("\n")

export type PendingHomeArchive = {
  load(): Promise<Buffer | null>
  save(bytes: Buffer): Promise<void>
  clear(): Promise<void>
}

export type HomeUpgradeOps = {
  pending: PendingHomeArchive
  needsPack: boolean
  pack: () => Promise<DesktopCommandResult>
  readPacked: () => Promise<Buffer>
  stopOld: () => Promise<void>
  removeOld: () => Promise<void>
  bootNew: () => Promise<void>
  extract: (archive: Buffer) => Promise<DesktopCommandResult>
}

export function pendingHomeArchive(
  desktopId: string,
  root = sandboxHome()
): PendingHomeArchive {
  const dir = join(root, "upgrades")
  const path = join(dir, `${microsandboxHomeVolumeName(desktopId)}.tar.gz`)
  return {
    async load() {
      try {
        return await readFile(path)
      } catch (error) {
        if (isNotFound(error)) return null
        throw error
      }
    },
    async save(bytes) {
      await mkdir(dir, { recursive: true, mode: 0o700 })
      await writeFile(`${path}.tmp`, bytes, { mode: 0o600, flush: true })
      await rename(`${path}.tmp`, path)
    },
    async clear() {
      await rm(path, { force: true })
    },
  }
}

function backupFailed(detail: string): DesktopRuntimeError {
  return new DesktopRuntimeError(
    detail || "Failed to archive existing desktop home",
    502,
    "MSB_UPGRADE_BACKUP_FAILED"
  )
}

async function packHome(ops: HomeUpgradeOps): Promise<Buffer | null> {
  const pack = await ops.pack()
  if (pack.exitCode !== 0) throw backupFailed(pack.stderr)
  if (/^no-archive$/m.test(pack.stdout)) return null
  const size = /^has-archive\s+(\d+)$/m.exec(pack.stdout)?.[1]
  const archive = await ops.readPacked()
  if (archive.length !== Number(size)) {
    throw backupFailed("Desktop home archive was not copied in full")
  }
  return archive
}

export async function runHomeUpgrade(ops: HomeUpgradeOps): Promise<void> {
  const pending = await ops.pending.load()
  const archive = pending ?? (ops.needsPack ? await packHome(ops) : null)
  // Saved only once the old desktop is stopped, so a failed stop cannot leave a stale archive for the retry.
  await ops.stopOld()
  if (archive && !pending) await ops.pending.save(archive)
  await ops.removeOld()
  await ops.bootNew()
  if (!archive) return
  const extracted = await ops.extract(archive)
  if (extracted.exitCode !== 0) {
    throw new DesktopRuntimeError(
      extracted.stderr || "Failed to restore the desktop home",
      502,
      "MSB_UPGRADE_RESTORE_FAILED"
    )
  }
  await ops.pending.clear()
}
