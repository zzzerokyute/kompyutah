import {
  jailArgs,
  jailCli,
  inspectJail,
  jailedSnapshotSelector,
  type JailedSnapshotRestore,
  requireJailStorage,
} from "./jail"

import {
  ExecFailedError,
  ImageNotFoundError,
  Checkpoint,
  Sandbox,
  SandboxNotFoundError,
  Snapshot,
  SnapshotNotFoundError,
} from "microsandbox"
import { RestoreBuilder, Volume, VolumeBuilder } from "microsandbox/native"

import {
  allocateMicrosandboxVncPort,
  collectUsedVncPorts,
  microsandboxHomeVolumeName,
  microsandboxName,
  microsandboxRestoreName,
  microsandboxVncPort,
  microsandboxVncUrl,
  planVncPublish,
  probeVncPortFree,
  publishedVncEndpoint,
  publishedVncHostPort,
  vncPortConflict,
  vncRebindCall,
  vncRebindLog,
} from "./address"
import {
  bindRestoredSandbox,
  applyCheckpointMode,
  captureMicrosandboxCheckpoint,
  removeSnapshotAndGroup,
  stopSandboxBounded,
  waitUntilSandboxStopped,
} from "./control"
import { memoryReleaseSteps } from "@kompyutah/domain"
import {
  GUEST_HOME_ARCHIVE,
  PACK_HOME_SCRIPT,
  extractHomeScript,
  pendingHomeArchive,
  runHomeUpgrade,
} from "./home-upgrade"
import { activeDiskLayout, resumeDiskLog, runResume } from "./recover-disk"
import {
  DesktopRuntimeError,
  type DesktopRuntime,
  type DesktopSandboxRef,
  type ObservedSandbox,
} from "./types"

const ROOT_DISK_MIB = 8192
const HOME_DIR = "/home/agent"
const HOME_ARCHIVE_TIMEOUT_MS = 600_000
const DESKTOP_ENTRY = "/usr/local/bin/start-desktop.sh"
const START_DESKTOP = `exec bash ${DESKTOP_ENTRY}`
const NOT_CONFIGURED = {
  status: 503 as const,
  code: "MSB_NOT_CONFIGURED",
  message:
    "Microsandbox desktop image is not set. Set MICROSANDBOX_DESKTOP_IMAGE and run the app container with --device /dev/kvm.",
}

export type MicrosandboxDesktopConfig = {
  requireLinuxJail?: boolean
  image: string
  memoryMib: number
  cpus: number
  vncHost: string
  vncBind: string
  listUsedVncPorts?: () => Promise<readonly number[]>
  probeVncPort?: (port: number) => Promise<boolean>
  ensureHomeVolume?: (desktopId: string) => Promise<string>
  onVncPortInUse?: (event: {
    desktopId: string
    sandboxId: string
    vncPort: number
  }) => void
  onVncRebind?: (line: string) => void
}

function fail(error: unknown, code: string): never {
  if (error instanceof DesktopRuntimeError) throw error
  const message =
    error instanceof Error ? error.message : "Microsandbox request failed"
  throw new DesktopRuntimeError(message, 502, code)
}

function commandScript(command: string): string {
  return [
    "if [ -f /tmp/kompyutah-session.env ]; then . /tmp/kompyutah-session.env; fi",
    'export DISPLAY="${DISPLAY:-:99}"',
    'export HOME="${HOME:-/home/agent}"',
    "export MISE_YES=1",
    'export PATH="${MISE_DATA_DIR:-$HOME/.local/share/mise}/shims:$HOME/.local/bin:$PATH"',
    command,
  ].join("\n")
}

async function outputOf(
  sandbox: Sandbox,
  command: string,
  options?: {
    timeoutMs?: number
    stdin?: string
    envs?: Record<string, string>
  }
): Promise<{ stdout: string; stderr: string; exitCode: number }> {
  const timeoutMs = options?.timeoutMs ?? 30_000
  try {
    const output = await sandbox.execWith("bash", (builder) => {
      let next = builder
        .args(["-lc", commandScript(command)])
        .envs({ DISPLAY: ":99", ...options?.envs })
        .timeoutMilliseconds(timeoutMs)
      if (options?.stdin !== undefined) {
        next = next.stdinBytes(Buffer.from(options.stdin, "utf8"))
      }
      return next
    })
    return {
      stdout: output.stdout(),
      stderr: output.stderr(),
      exitCode: output.code,
    }
  } catch (error) {
    if (error instanceof ExecFailedError) {
      return {
        stdout: "",
        stderr: error.message,
        exitCode: 1,
      }
    }
    throw error
  }
}

// The SDK filesystem operates outside the workload user. Keep caller-selected
// paths under the guest kernel's agent permissions, including symlink targets.
async function desktopFile(sandbox: Sandbox, path: string, content?: string) {
  const result = await sandbox.execWith("/usr/bin/python3", (builder) => {
    const script =
      content === undefined
        ? "import sys;sys.stdout.buffer.write(open(sys.argv[1], 'rb').read())"
        : "import sys;open(sys.argv[1], 'wb').write(sys.stdin.buffer.read())"
    const command = builder
      .user("agent")
      .args(["-I", "-c", script, path])
      .timeoutMilliseconds(30000)
    return content === undefined
      ? command
      : command.stdinBytes(Buffer.from(content))
  })
  if (result.code !== 0) throw new Error("Desktop file operation failed")
  return result.stdout()
}

async function vncIsUp(sandbox: Sandbox): Promise<boolean> {
  const result = await outputOf(
    sandbox,
    "curl -fsS --max-time 1 -o /dev/null http://127.0.0.1:6080/ && echo up || echo down",
    { timeoutMs: 5_000 }
  )
  return result.stdout.includes("up")
}

async function ensureDesktop(sandbox: Sandbox): Promise<void> {
  if (await vncIsUp(sandbox)) return
  await sandbox.execDetachedWith("bash", (builder) =>
    builder.args(["-c", START_DESKTOP]).stdinNull()
  )
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (await vncIsUp(sandbox)) return
    await new Promise((resolve) => setTimeout(resolve, 300))
  }
  throw new DesktopRuntimeError(
    "Desktop display did not open noVNC on port 6080",
    502,
    "MSB_DESKTOP_FAILED"
  )
}

function observeStatus(status: string): ObservedSandbox {
  if (status === "running" || status === "starting" || status === "draining") {
    return "running"
  }
  if (status === "paused") return "paused"
  if (status === "stopped" || status === "created") return "stopped"
  return "crashed"
}

function homeMount(config: unknown): string | null {
  const mounts = (
    config as { spec?: { mounts?: { guest?: string; name?: string }[] } }
  )?.spec?.mounts
  return mounts?.find((mount) => mount.guest === HOME_DIR)?.name ?? null
}

async function openCheckpoint(snapshotId: string) {
  const checkpoint = await Checkpoint.get(snapshotId)
  const manifest = await checkpoint.manifest()
  const extensions = manifest.extensions as
    | Record<string, { guest_paths?: string[] }>
    | undefined
  const mounts = extensions?.["microsandbox.external-mounts"]?.guest_paths
  return {
    needsHome: mounts?.includes(HOME_DIR) ?? false,
    meta: checkpoint,
  }
}

async function openSandbox(name: string): Promise<Sandbox | null> {
  try {
    return await Sandbox.get(name)
  } catch (error) {
    if (error instanceof SandboxNotFoundError) return null
    throw error
  }
}

export async function boundVncPort(sandboxId: string): Promise<number | null> {
  const sandbox = await openSandbox(sandboxId)
  if (!sandbox) return null
  return publishedVncHostPort(await sandbox.config())
}

function stopBounded(sandbox: Sandbox): Promise<void> {
  return stopSandboxBounded({
    status: () => sandbox.status(),
    resume: () => sandbox.resume(),
    stopWithTimeout: (timeoutMs) => sandbox.stopWithTimeout(timeoutMs),
    killWithTimeout: (timeoutMs) => sandbox.killWithTimeout(timeoutMs),
  })
}

async function runningOnVolume(volName: string): Promise<string[]> {
  const names: string[] = []
  let cursor: string | undefined
  do {
    const page = await Sandbox.listWith((list) => {
      const limited = list.limit(100)
      return cursor ? limited.cursor(cursor) : limited
    })
    for (const listed of page.sandboxes) {
      const state = observeStatus(await listed.status())
      if (state !== "running" && state !== "paused") continue
      if (homeMount(await listed.config()) === volName) names.push(listed.name)
    }
    cursor = page.nextCursor ?? undefined
  } while (cursor)
  return names
}

export async function listPersistedVncPorts(): Promise<number[]> {
  return collectUsedVncPorts(async (cursor) => {
    const page = await Sandbox.listWith((list) => {
      const limited = list.limit(100)
      return cursor ? limited.cursor(cursor) : limited
    })
    const sandboxes = []
    for (const sandbox of page.sandboxes) {
      let config: unknown = null
      try {
        config = await sandbox.config()
      } catch {
        config = null
      }
      sandboxes.push({ name: sandbox.name, config })
    }
    return { sandboxes, nextCursor: page.nextCursor }
  })
}

async function stopKeepingDisk(sandbox: Sandbox): Promise<void> {
  await waitUntilSandboxStopped({
    requestStop: () => sandbox.requestStop(),
    stopWithTimeout: (timeoutMs) => sandbox.stopWithTimeout(timeoutMs),
    status: () => sandbox.status(),
  })
}

async function settledStatus(sandbox: Sandbox): Promise<string> {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const status = await sandbox.status()
    if (status !== "starting" && status !== "draining") return status
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  return sandbox.status()
}

async function restartCrashed(
  sandbox: Sandbox,
  name: string
): Promise<Sandbox> {
  const restart = (
    sandbox as Sandbox & {
      restart?: (options: { detached: boolean }) => Promise<Sandbox>
    }
  ).restart
  if (!restart) return Sandbox.startDetached(name)
  return restart.call(sandbox, { detached: true })
}

async function runningSandbox(
  name: string,
  verify?: () => Promise<void>,
  onStartError?: (error: unknown) => void | Promise<void>
): Promise<Sandbox> {
  let sandbox = await openSandbox(name)
  if (!sandbox) {
    throw new DesktopRuntimeError(
      `Microsandbox desktop ${name} does not exist`,
      404,
      "MSB_NOT_FOUND"
    )
  }
  let status = await settledStatus(sandbox)
  try {
    if (status === "paused") {
      await sandbox.resume()
    } else if (status === "crashed") {
      sandbox = await restartCrashed(sandbox, name)
      status = await settledStatus(sandbox)
    } else if (status === "stopped" || status === "created") {
      sandbox = await Sandbox.startDetached(name)
      status = await settledStatus(sandbox)
    }
    if (status === "paused") await sandbox.resume()
  } catch (error) {
    if (error instanceof DesktopRuntimeError) throw error
    if (onStartError) await onStartError(error)
    throw error
  }
  await verify?.()
  await ensureDesktop(sandbox)
  return sandbox
}

export function createMicrosandboxRuntime(
  config: MicrosandboxDesktopConfig
): DesktopRuntime {
  const image = config.image.trim()
  const jailed =
    config.requireLinuxJail ||
    (process.platform === "linux" && process.env.NODE_ENV === "production")
  if (jailed) requireJailStorage()
  async function launch(
    name: string,
    port: number,
    home: string | null,
    source: { image: string } | { snapshot: JailedSnapshotRestore }
  ) {
    requireJailStorage()
    if ((await jailCli(["--version"])) !== "msb 0.9.0-rc.2")
      throw new Error("Microsandbox CLI version mismatch")
    await jailCli(jailArgs(config, name, port, home, source))
  }

  function raiseIfPortTaken(
    desktopId: string,
    sandboxId: string,
    vncPort: number,
    error: unknown
  ): void {
    const conflict = vncPortConflict(sandboxId, vncPort, error)
    if (!conflict) return
    config.onVncPortInUse?.({
      desktopId,
      sandboxId,
      vncPort: conflict.vncPort,
    })
    throw conflict
  }

  async function portFor(name: string, fallback?: number): Promise<number> {
    return (await boundVncPort(name)) ?? fallback ?? microsandboxVncPort(name)
  }

  function probePort(port: number): Promise<boolean> {
    return config.probeVncPort
      ? config.probeVncPort(port)
      : probeVncPortFree(port, config.vncBind)
  }

  async function alignVncPublish(
    name: string,
    desktopId: string
  ): Promise<void> {
    const sandbox = await openSandbox(name)
    if (!sandbox) return
    const spec = await sandbox.config()
    const previous = publishedVncEndpoint(spec)
    const storedPort = previous?.port ?? null
    const persisted = await listPersistedVncPorts()
    const heldByOthers = [...persisted]
    if (storedPort !== null) {
      const own = heldByOthers.indexOf(storedPort)
      if (own >= 0) heldByOthers.splice(own, 1)
    }
    const portBusy = storedPort !== null && !(await probePort(storedPort))
    const plan = await planVncPublish({
      storedPort,
      storedBind: previous?.bind ?? null,
      configuredBind: config.vncBind,
      heldByOthers,
      portBusy,
      allocate: (usedPorts) =>
        allocateMicrosandboxVncPort({
          usedPorts,
          probe: probePort,
        }),
    })
    const call = vncRebindCall({
      nextPort: plan.port,
      nextBind: plan.bind,
      previous,
    })
    if (!plan.rebind || !call) return
    await sandbox.modify({
      policy: "next_start",
      ports: call.ports,
      portsRemove: call.portsRemove,
    })
    config.onVncRebind?.(
      vncRebindLog({
        desktopId,
        sandboxId: name,
        vncPort: plan.port,
        fromPort: previous?.port ?? null,
        fromBind: previous?.bind ?? null,
      })
    )
  }

  async function startNamed(
    name: string,
    desktopId: string,
    fallback?: number
  ): Promise<Sandbox> {
    const existing = await openSandbox(name)
    if (jailed) await inspectJail(name, config, false)
    if (existing) {
      const status = await settledStatus(existing)
      if (
        status === "stopped" ||
        status === "crashed" ||
        status === "created"
      ) {
        await alignVncPublish(name, desktopId)
      }
    }
    return runningSandbox(
      name,
      jailed ? () => inspectJail(name, config, true) : undefined,
      async (error) => {
        raiseIfPortTaken(desktopId, name, await portFor(name, fallback), error)
      }
    )
  }

  async function allocatePort(): Promise<number> {
    const used = config.listUsedVncPorts
      ? await config.listUsedVncPorts()
      : await listPersistedVncPorts()
    return allocateMicrosandboxVncPort({
      usedPorts: used,
      probe: (port) =>
        config.probeVncPort
          ? config.probeVncPort(port)
          : probeVncPortFree(port, config.vncBind),
    })
  }

  async function ensureHomeVolume(desktopId: string): Promise<string> {
    const volName = microsandboxHomeVolumeName(desktopId)
    let vol: Volume
    try {
      vol = await Volume.get(volName)
    } catch {
      vol = await new VolumeBuilder(volName).disk().size(ROOT_DISK_MIB).create()
    }
    for (const dir of ["workspace", "notes"]) {
      try {
        await vol.fs().mkdir(dir)
      } catch {
        // Directory may already exist on the volume.
      }
    }
    return volName
  }

  async function homeVolumeExists(desktopId: string): Promise<boolean> {
    const volName = microsandboxHomeVolumeName(desktopId)
    try {
      await Volume.get(volName)
      return true
    } catch {
      return false
    }
  }

  function homeVolume(desktopId: string): Promise<string> {
    return config.ensureHomeVolume
      ? config.ensureHomeVolume(desktopId)
      : ensureHomeVolume(desktopId)
  }

  async function bootNew(
    name: string,
    desktopId: string,
    withHome = true
  ): Promise<void> {
    const port = await allocatePort()
    const volName = withHome ? await homeVolume(desktopId) : null
    try {
      if (jailed) {
        await launch(name, port, volName, { image })
        await startNamed(name, desktopId, port)
        return
      }
      const builder = Sandbox.builder(name)
        .image(image)
        .cpus(config.cpus)
        .memory(config.memoryMib)
        .rootDisk(ROOT_DISK_MIB)
        .workdir(HOME_DIR)
        .portBind(config.vncBind, port, 6080)
        .detached(true)
        .pullPolicy("if-missing")
      const sandbox = await (
        volName
          ? builder.volume(HOME_DIR, (mount) => mount.named(volName))
          : builder
      ).connectOrCreate()
      await sandbox.detach()
      await startNamed(name, desktopId, port)
    } catch (error) {
      if (error instanceof ImageNotFoundError) {
        fail(error, "MSB_IMAGE_MISSING")
      }
      raiseIfPortTaken(desktopId, name, port, error)
      fail(error, "MSB_CREATE_FAILED")
    }
  }

  function remember(
    code: "DESKTOP_FRESH_DISK" | "DESKTOP_DISK_REATTACHED",
    name: string,
    desktopId: string,
    reason: string,
    slot: { reason?: string },
    recovered?: string | null
  ): void {
    const line = resumeDiskLog({
      code,
      sandboxId: name,
      desktopId,
      reason,
      recovered,
    })
    console.log(line)
    slot.reason = line
  }

  async function ensureNamed(
    name: string,
    desktopId: string,
    recoverWithHome = true
  ): Promise<DesktopSandboxRef> {
    const disk = activeDiskLayout()
    const slot: { reason?: string } = {}
    await runResume(name, {
      registered: async () => (await openSandbox(name)) !== null,
      disk: () => disk.readState(name),
      startRegistered: async () => {
        await startNamed(name, desktopId)
      },
      park: () => disk.park(name),
      createEmpty: async () => {
        // A disk that predates the home volume holds /home/agent itself, so a mount would hide it.
        const withHome =
          (await disk.readState(name)) === "absent" ||
          (recoverWithHome && (await homeVolumeExists(desktopId)))
        await bootNew(name, desktopId, withHome)
      },
      stopKeepingDisk: async () => {
        const sandbox = await openSandbox(name)
        if (!sandbox) return
        await stopKeepingDisk(sandbox)
      },
      restoreHeldDisk: () => disk.restore(name),
      dropHold: () => disk.dropHold(name),
      unpark: () => disk.unpark(name),
      onFresh: () =>
        remember("DESKTOP_FRESH_DISK", name, desktopId, "no-data", slot),
      onReattach: (recovered) =>
        remember(
          "DESKTOP_DISK_REATTACHED",
          name,
          desktopId,
          "existing-disk",
          slot,
          recovered
        ),
    })
    const port = await boundVncPort(name)
    if (port === null) {
      throw new DesktopRuntimeError(
        `Microsandbox desktop ${name} has no published VNC port`,
        502,
        "MSB_VNC_PORT_MISSING"
      )
    }
    return {
      sandboxId: name,
      vncPort: port,
      ...(slot.reason ? { bootReason: slot.reason } : {}),
    }
  }

  return {
    kind: "microsandbox",
    isConfigured: () => image.length > 0,
    notConfigured: NOT_CONFIGURED,
    async create(input) {
      if (!image)
        throw new DesktopRuntimeError(
          NOT_CONFIGURED.message,
          503,
          NOT_CONFIGURED.code
        )
      return ensureNamed(microsandboxName(input.userId), input.userId)
    },
    async restore(input) {
      if (!image)
        throw new DesktopRuntimeError(
          NOT_CONFIGURED.message,
          503,
          NOT_CONFIGURED.code
        )
      const name = microsandboxRestoreName(input.userId)
      const port = await allocatePort()
      const priorDisk = await activeDiskLayout().readState(name)
      const stopped: string[] = []
      try {
        const checkpoint = await openCheckpoint(input.snapshotId)
        const selector = jailed
          ? jailedSnapshotSelector(input.snapshotId, checkpoint.meta)
          : null
        const volName = checkpoint.needsHome
          ? await homeVolume(input.userId)
          : null
        // microsandbox attaches a disk volume to one running sandbox at a time.
        for (const holder of volName ? await runningOnVolume(volName) : []) {
          stopped.push(holder)
          const sandbox = await openSandbox(holder)
          if (sandbox) await stopBounded(sandbox)
        }
        if (selector) await launch(name, port, volName, { snapshot: selector })
        else
          await bindRestoredSandbox({
            snapshotId: input.snapshotId,
            name,
            bind: config.vncBind,
            port,
            cpus: config.cpus,
            memoryMib: config.memoryMib,
            open: (snapshotId) => {
              const builder = new RestoreBuilder(snapshotId)
                .cpus(config.cpus)
                .memory(config.memoryMib)
              return volName
                ? builder.volume(HOME_DIR, (mount) => mount.named(volName))
                : builder
            },
          })
        await startNamed(name, input.userId, port)
        return { sandboxId: name, vncPort: port }
      } catch (error) {
        try {
          const leftover = await openSandbox(name)
          if (leftover) {
            await stopBounded(leftover)
            if (priorDisk === "absent") {
              await Sandbox.remove(name)
            } else {
              console.error(
                JSON.stringify({
                  code: "MSB_RESTORE_CLEANUP_KEPT",
                  sandboxId: name,
                  reason: "sandbox directory already had a disk",
                })
              )
            }
          }
        } catch {}
        for (const holder of stopped) {
          await startNamed(holder, input.userId).catch((restartError) =>
            console.error(
              JSON.stringify({
                code: "MSB_RESTORE_RESTART_FAILED",
                sandboxId: holder,
                detail:
                  restartError instanceof Error
                    ? restartError.message
                    : "restart failed",
              })
            )
          )
        }
        raiseIfPortTaken(input.userId, name, port, error)
        fail(error, "MSB_RESTORE_FAILED")
      }
    },
    async observe(sandboxId) {
      try {
        const sandbox = await openSandbox(sandboxId)
        if (!sandbox) return "missing"
        return observeStatus(await sandbox.status())
      } catch (error) {
        fail(error, "MSB_GET_FAILED")
      }
    },
    async get(sandboxId) {
      try {
        const sandbox = await openSandbox(sandboxId)
        if (!sandbox) return null
        const status = observeStatus(await sandbox.status())
        if (status === "running") {
          if (jailed) await inspectJail(sandboxId, config, true)
          await ensureDesktop(sandbox)
          return { sandboxId, state: "running" }
        }
        if (
          status === "paused" ||
          status === "stopped" ||
          status === "crashed"
        ) {
          return { sandboxId, state: "paused" }
        }
        return null
      } catch (error) {
        fail(error, "MSB_GET_FAILED")
      }
    },
    async resume(sandboxId, _timeoutSeconds, desktopId = "") {
      try {
        return await ensureNamed(sandboxId, desktopId)
      } catch (error) {
        fail(error, "MSB_RESUME_FAILED")
      }
    },
    async pause(sandboxId) {
      try {
        const sandbox = await openSandbox(sandboxId)
        if (!sandbox) {
          throw new DesktopRuntimeError(
            `Microsandbox desktop ${sandboxId} does not exist`,
            404,
            "MSB_NOT_FOUND"
          )
        }
        const step = memoryReleaseSteps(observeStatus(await sandbox.status()))
        if (step === "resume-then-stop") {
          await sandbox.resume()
          await settledStatus(sandbox)
        }
        if (step !== "none") {
          const current = observeStatus(await sandbox.status())
          if (current !== "stopped" && current !== "missing") {
            await stopKeepingDisk(sandbox)
          }
        }
      } catch (error) {
        fail(error, "MSB_PAUSE_FAILED")
      }
    },
    async kill(sandboxId) {
      try {
        const sandbox = await openSandbox(sandboxId)
        if (!sandbox) return
        await stopBounded(sandbox)
      } catch (error) {
        if (error instanceof SandboxNotFoundError) return
        fail(error, "MSB_KILL_FAILED")
      }
    },
    async upgrade(sandboxId, desktopId = "") {
      if (!desktopId) {
        throw new DesktopRuntimeError(
          "desktopId is required to upgrade a microsandbox desktop",
          400,
          "MSB_UPGRADE_INVALID"
        )
      }
      try {
        const disk = await activeDiskLayout().readState(sandboxId)
        const registered = (await openSandbox(sandboxId)) !== null
        if (disk === "hold" || (disk === "user-data" && !registered)) {
          await ensureNamed(sandboxId, desktopId, false)
        }
        const existing = await openSandbox(sandboxId)
        const hadVolume = await homeVolumeExists(desktopId)
        await runHomeUpgrade({
          pending: pendingHomeArchive(desktopId),
          needsPack:
            existing !== null && homeMount(await existing.config()) === null,
          pack: async () =>
            outputOf(await startNamed(sandboxId, desktopId), PACK_HOME_SCRIPT, {
              timeoutMs: HOME_ARCHIVE_TIMEOUT_MS,
            }),
          copyToHost: async (path) => {
            const packed = await startNamed(sandboxId, desktopId)
            await packed.fs().copyToHost(GUEST_HOME_ARCHIVE, path)
          },
          stopOld: async () => {
            if (existing) await stopBounded(existing)
          },
          removeOld: async () => {
            if (!existing) return
            try {
              await Sandbox.remove(sandboxId)
            } catch (error) {
              if (!(error instanceof SandboxNotFoundError)) throw error
            }
          },
          bootNew: () => bootNew(sandboxId, desktopId),
          extract: async (path) => {
            const upgraded = await startNamed(sandboxId, desktopId)
            await upgraded
              .fs()
              .copyFromHost(path, "/run/kompyutah-import/home.tar.gz")
            return outputOf(
              upgraded,
              extractHomeScript({ keepExisting: hadVolume }),
              { timeoutMs: HOME_ARCHIVE_TIMEOUT_MS }
            )
          },
        })

        const port = await boundVncPort(sandboxId)
        if (port === null) {
          throw new DesktopRuntimeError(
            `Microsandbox desktop ${sandboxId} has no published VNC port after upgrade`,
            502,
            "MSB_VNC_PORT_MISSING"
          )
        }
        return { sandboxId, vncPort: port }
      } catch (error) {
        fail(error, "MSB_UPGRADE_FAILED")
      }
    },
    vncUrl(sandboxId, _domain, options) {
      return microsandboxVncUrl(sandboxId, config.vncHost, options)
    },
    async snapshot(sandboxId, options) {
      try {
        const sandbox = await openSandbox(sandboxId)
        if (!sandbox) {
          throw new DesktopRuntimeError(
            `Microsandbox desktop ${sandboxId} does not exist`,
            404,
            "MSB_NOT_FOUND"
          )
        }
        const name = options?.name ?? `snap-${sandboxId}`
        const mode = options?.mode === "full" ? "full" : "filesystem"
        const captured = await captureMicrosandboxCheckpoint(
          () =>
            sandbox.snapshotWith(name, (capture) =>
              applyCheckpointMode(capture, mode)
            ),
          mode
        )
        return { snapshotId: captured.snapshotId, names: [captured.snapshotId] }
      } catch (error) {
        fail(error, "MSB_SNAPSHOT_FAILED")
      }
    },
    async deleteSnapshot(snapshotId) {
      try {
        return await removeSnapshotAndGroup({
          snapshotId,
          getCheckpoint: (id) => Checkpoint.get(id),
          removeCheckpoint: (id) => Checkpoint.remove(id),
          getGroup: (name) => Snapshot.get(name),
          missing: (error) => error instanceof SnapshotNotFoundError,
        })
      } catch (error) {
        fail(error, "MSB_SNAPSHOT_DELETE_FAILED")
      }
    },
    async run(sandboxId, command, options) {
      try {
        const sandbox = await startNamed(sandboxId, options?.desktopId ?? "")
        return await outputOf(sandbox, command, options)
      } catch (error) {
        fail(error, "MSB_COMMAND_FAILED")
      }
    },
    async readFile(sandboxId, path, desktopId = "") {
      try {
        const sandbox = await startNamed(sandboxId, desktopId)
        return await desktopFile(sandbox, path)
      } catch (error) {
        fail(error, "MSB_READ_FAILED")
      }
    },
    async writeFile(sandboxId, path, content, desktopId = "") {
      try {
        const sandbox = await startNamed(sandboxId, desktopId)
        await desktopFile(sandbox, path, content)
      } catch (error) {
        fail(error, "MSB_WRITE_FAILED")
      }
    },
    async screenshot(sandboxId, desktopId = "") {
      try {
        const sandbox = await startNamed(sandboxId, desktopId)
        const shot = await outputOf(
          sandbox,
          "scrot -o /tmp/kompyutah-shot.png",
          { timeoutMs: 15_000 }
        )
        if (shot.exitCode !== 0) {
          throw new DesktopRuntimeError(
            shot.stderr || "scrot failed",
            502,
            "MSB_SCREENSHOT_FAILED"
          )
        }
        const bytes = await sandbox.fs().read("/tmp/kompyutah-shot.png")
        return Buffer.from(bytes).toString("base64")
      } catch (error) {
        fail(error, "MSB_SCREENSHOT_FAILED")
      }
    },
  }
}
