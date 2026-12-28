import { execFile } from "node:child_process"
import { readFileSync, statSync, statfsSync } from "node:fs"
import { join, isAbsolute } from "node:path"
import { promisify } from "node:util"

import { DesktopRuntimeError } from "./types"

const exec = promisify(execFile)
const jailBinary = "/usr/local/bin/msb"
const profile = "linux-jail-v1"
const tasks = 256
const disk = "8G"
type Plan = { cpus: number; memoryMib: number; vncBind: string }

export type JailedSnapshotRestore = {
  group: string
  checkpoint: string
}

/** Map SDK checkpoint metadata to supervised `msb create` snapshot flags. */
export function jailedSnapshotSelector(
  requestedId: string,
  checkpoint: { group: string | null; id: string; reference: string }
): JailedSnapshotRestore {
  // The local SDK stores absolute references. Only pass the resolved group and
  // immutable member to the CLI: supervised PendingPaths can boot an empty root.
  const { group, id, reference } = checkpoint
  if (!group || !/^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/.test(group)) {
    throw new DesktopRuntimeError(
      "Checkpoint has no usable snapshot group",
      502,
      "MSB_SNAPSHOT_GROUP_MISSING"
    )
  }
  if (
    !/^snap_[a-f0-9]{32}$/.test(id) ||
    (requestedId !== id &&
      !(
        isAbsolute(requestedId) &&
        requestedId === reference &&
        reference.endsWith("/" + group + "/" + id)
      ))
  ) {
    throw new DesktopRuntimeError(
      "Jailed restore requires an exact checkpoint",
      400,
      "MSB_SNAPSHOT_ID_INEXACT"
    )
  }
  return { group, checkpoint: checkpoint.id }
}

export function jailArgs(
  plan: Plan,
  name: string,
  port: number,
  home: string | null,
  source: { image: string } | { snapshot: JailedSnapshotRestore }
) {
  return [
    "create",
    "--local",
    "--supervised",
    "--require-running",
    "--isolation-profile",
    profile,
    "--jail-max-tasks",
    String(tasks),
    "--jail-cpu-quota-millicores",
    String(plan.cpus * 1000),
    "--name",
    name,
    "--cpus",
    String(plan.cpus),
    "--memory",
    plan.memoryMib + "M",
    "--port",
    plan.vncBind + ":" + port + ":6080",
    // -v NAME:DEST requests a directory volume, and restore has no other named-volume flag.
    ...(home
      ? ["--mount-named", home + ":/home/agent:kind=disk,size=" + disk]
      : []),
    ...("snapshot" in source
      ? [
          "--from-snapshot",
          source.snapshot.group,
          "--checkpoint",
          source.snapshot.checkpoint,
        ]
      : ["--root-disk", disk, "--workdir", "/home/agent", "--", source.image]),
  ]
}

export function verifyJail(
  record: {
    isolation?: {
      profile?: string
      applied?: Record<string, { value: number }>
    }
    active_config?: { resources?: { max_memory_mib: number } }
  },
  plan: Plan,
  running: boolean
) {
  const isolation = record.isolation
  if (isolation?.profile !== profile)
    throw new Error("Desktop requires linux-jail-v1")
  if (
    running &&
    (isolation.applied?.max_tasks?.value !== tasks ||
      isolation.applied?.cpu_quota_millicores?.value !== plan.cpus * 1000 ||
      record.active_config?.resources?.max_memory_mib !== plan.memoryMib)
  )
    throw new Error("Desktop jail limits unverified")
}

export function requireJailStorage() {
  if (process.env.MSB_PATH !== jailBinary)
    throw new Error("Set MSB_PATH=/usr/local/bin/msb for the jailed host agent")
  const home = process.env.MSB_HOME
  const limit = Number(process.env.MICROSANDBOX_STORAGE_GIB)
  if (!home || !isAbsolute(home) || !Number.isSafeInteger(limit) || limit < 1)
    throw new Error("Set MSB_HOME and MICROSANDBOX_STORAGE_GIB")
  const fs = statfsSync(home)
  if (
    statSync(home).dev === statSync(join(home, "..")).dev ||
    fs.type !== 0xef53 ||
    fs.blocks * fs.bsize > limit * 2 ** 30
  )
    throw new Error("MSB_HOME requires a dedicated capped ext4 filesystem")
  const jail = JSON.parse(readFileSync(join(home, "config.json"), "utf8"))
    .supervisor?.jailer
  if (jail?.memory_overhead_mib !== 768)
    throw new Error("Expected 768 MiB jail memory overhead")
}

export async function jailCli(args: string[]) {
  try {
    const { stdout } = await exec(jailBinary, args, {
      timeout: 180000,
      maxBuffer: 8 * 1024 * 1024,
    })
    return stdout.trim()
  } catch {
    // CLI failures can carry guest configuration, including environment values.
    throw new Error("Microsandbox jail command failed: " + args[0])
  }
}
export async function inspectJail(name: string, plan: Plan, running: boolean) {
  verifyJail(
    JSON.parse(await jailCli(["inspect", "--local", "--format", "json", name])),
    plan,
    running
  )
}
