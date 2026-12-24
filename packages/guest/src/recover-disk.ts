import { mkdir, readdir, rename, rm, stat } from "node:fs/promises"
import { homedir } from "node:os"
import { join } from "node:path"

import { DesktopRuntimeError } from "./types"
import { withSandboxLock } from "./sandbox-lock"

const DISK_FILES = ["upper.ext4", "rootfs.raw"] as const

export type DiskState = "user-data" | "hold" | "absent"

export type ResumeStep = "start" | "reattach" | "fresh"

export type ResumeOps = {
  registered: () => Promise<boolean>
  disk: () => Promise<DiskState>
  startRegistered: () => Promise<void>
  park: () => Promise<void>
  createEmpty: () => Promise<void>
  stopKeepingDisk: () => Promise<void>
  restoreHeldDisk: () => Promise<void>
  dropHold: () => Promise<string | null>
  unpark: () => Promise<void>
  onFresh: () => void
  onReattach: (recovered: string | null) => void
}

export function assertSandboxName(name: string): void {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,126}$/.test(name)) {
    throw new DesktopRuntimeError("invalid sandbox name", 400, "MSB_BAD_NAME")
  }
}

export function sandboxHome(): string {
  const configured = process.env.MSB_HOME?.trim()
  if (configured) return configured
  return join(homedir(), ".microsandbox")
}

export function sandboxDir(name: string, root = sandboxHome()): string {
  assertSandboxName(name)
  return join(root, "sandboxes", name)
}

export function sandboxHoldDir(name: string, root = sandboxHome()): string {
  assertSandboxName(name)
  return join(root, "sandboxes", `${name}.hold`)
}

async function fileHasData(path: string): Promise<boolean> {
  try {
    const info = await stat(path)
    return info.isFile() && info.size > 0
  } catch (error) {
    if (isNotFound(error)) return false
    throw error
  }
}

export function isNotFound(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "ENOENT"
  )
}

async function pathExists(path: string): Promise<boolean> {
  try {
    await stat(path)
    return true
  } catch (error) {
    if (isNotFound(error)) return false
    throw error
  }
}

async function directoryHasDisk(dir: string): Promise<boolean> {
  for (const file of DISK_FILES) {
    if (await fileHasData(join(dir, file))) return true
  }
  try {
    const entries = await readdir(dir)
    return entries.some(
      (name) =>
        name.endsWith(".qcow2") ||
        name === "root-disk.json" ||
        name === "layers"
    )
  } catch (error) {
    if (isNotFound(error)) return false
    throw error
  }
}

function sandboxEmptyDir(name: string, root: string): string {
  return join(root, "sandboxes", `${name}.empty`)
}

export function createFilesystemDiskLayout(root = sandboxHome()): {
  readState(name: string): Promise<DiskState>
  park(name: string): Promise<void>
  restore(name: string): Promise<void>
  dropHold(name: string): Promise<string | null>
  unpark(name: string): Promise<void>
} {
  return {
    async readState(name) {
      if (await directoryHasDisk(sandboxHoldDir(name, root))) {
        return "hold"
      }
      if (await directoryHasDisk(sandboxDir(name, root))) {
        return "user-data"
      }
      return "absent"
    },
    async park(name) {
      const held = sandboxHoldDir(name, root)
      if (await pathExists(held)) {
        throw new DesktopRuntimeError(
          "sandbox disk hold already exists",
          502,
          "MSB_DISK_HOLD_EXISTS"
        )
      }
      await mkdir(join(root, "sandboxes"), { recursive: true })
      await rename(sandboxDir(name, root), held)
    },
    async restore(name) {
      const live = sandboxDir(name, root)
      const held = sandboxHoldDir(name, root)
      const aside = sandboxEmptyDir(name, root)
      if (await pathExists(live)) {
        if (await pathExists(aside)) {
          throw new DesktopRuntimeError(
            "sandbox empty directory already exists",
            502,
            "MSB_DISK_ASIDE_EXISTS"
          )
        }
        await rename(live, aside)
      }
      await rename(held, live)
    },
    async dropHold(name) {
      const held = sandboxHoldDir(name, root)
      let recovered: string | null = null
      if (await pathExists(held)) {
        const stamp = new Date().toISOString().replace(/[:.]/g, "-")
        const dest = join(root, "recovered", `${name}-${stamp}`)
        await mkdir(join(root, "recovered"), { recursive: true })
        await rename(held, dest)
        recovered = dest
      }
      await rm(sandboxEmptyDir(name, root), { recursive: true, force: true })
      const live = sandboxDir(name, root)
      for (const file of DISK_FILES) {
        await rm(join(live, `${file}.empty`), { force: true })
      }
      return recovered
    },
    async unpark(name) {
      const live = sandboxDir(name, root)
      const held = sandboxHoldDir(name, root)
      if (!(await pathExists(held))) return
      if (await pathExists(live)) {
        const aside = join(root, "sandboxes", `${name}.empty`)
        if (await pathExists(aside)) {
          throw new DesktopRuntimeError(
            "sandbox empty directory already exists",
            502,
            "MSB_DISK_ASIDE_EXISTS"
          )
        }
        await rename(live, aside)
      }
      await rename(held, live)
    },
  }
}

let layoutOverride: ReturnType<typeof createFilesystemDiskLayout> | null = null

export function setDiskLayoutForTests(
  layout: ReturnType<typeof createFilesystemDiskLayout> | null
): void {
  layoutOverride = layout
}

export function activeDiskLayout(): ReturnType<
  typeof createFilesystemDiskLayout
> {
  return layoutOverride ?? createFilesystemDiskLayout()
}

export function resumeDiskLog(input: {
  code: "DESKTOP_FRESH_DISK" | "DESKTOP_DISK_REATTACHED"
  sandboxId: string
  desktopId: string
  reason: string
  recovered?: string | null
}): string {
  return JSON.stringify({
    code: input.code,
    sandboxId: input.sandboxId,
    desktopId: input.desktopId,
    reason: input.reason,
    ...(input.recovered ? { recovered: input.recovered } : {}),
  })
}

export async function runResume(
  name: string,
  ops: ResumeOps
): Promise<ResumeStep> {
  return withSandboxLock(name, async () => {
    const registered = await ops.registered()
    const disk = await ops.disk()
    if (registered && disk !== "hold") {
      await ops.startRegistered()
      return "start"
    }
    if (!registered && disk === "absent") {
      await ops.createEmpty()
      ops.onFresh()
      return "fresh"
    }
    if (!registered && disk === "user-data") {
      await ops.park()
    }
    if (!(await ops.registered())) {
      try {
        await ops.createEmpty()
      } catch (error) {
        try {
          await ops.unpark()
        } catch (unparkError) {
          console.error(
            JSON.stringify({
              code: "DESKTOP_DISK_UNPARK_FAILED",
              sandboxId: name,
              detail:
                unparkError instanceof Error
                  ? unparkError.message
                  : "unpark failed",
            })
          )
        }
        throw error
      }
    }
    await ops.stopKeepingDisk()
    await ops.restoreHeldDisk()
    await ops.startRegistered()
    const recovered = await ops.dropHold()
    ops.onReattach(recovered)
    return "reattach"
  })
}
