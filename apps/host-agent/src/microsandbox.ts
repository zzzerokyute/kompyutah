import type {
  HostGuestReply,
  HostGuestRequest,
  IdleGuestPhase,
} from "@kompyutah/domain"

type GuestRuntime = Awaited<ReturnType<typeof loadRuntime>>

let started: GuestRuntime | undefined

function imageName(): string {
  const image = process.env.MICROSANDBOX_DESKTOP_IMAGE?.trim()
  return image && image.length > 0 ? image : "kompyutah-desktop:local"
}

function positiveNumber(raw: string | undefined, fallback: number): number {
  const parsed = Number(raw)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

async function loadRuntime() {
  const { createMicrosandboxRuntime } = await import("@kompyutah/guest/runtime")
  return createMicrosandboxRuntime({
    image: imageName(),
    memoryMib: positiveNumber(
      process.env.MICROSANDBOX_DESKTOP_MEMORY_MIB,
      1536
    ),
    cpus: positiveNumber(process.env.MICROSANDBOX_DESKTOP_CPUS, 2),
    vncHost: process.env.MICROSANDBOX_VNC_HOST?.trim() || "127.0.0.1",
    vncBind: process.env.MICROSANDBOX_VNC_BIND?.trim() || "127.0.0.1",
    onVncPortInUse: ({ desktopId, vncPort }) => {
      console.log(vncPortInUseLog(desktopId, vncPort))
    },
    onVncRebind: (line) => {
      console.log(line)
    },
  })
}

export function vncPortInUseLog(desktopId: string, vncPort: number): string {
  return JSON.stringify({
    code: "MSB_VNC_PORT_IN_USE",
    desktopId,
    vncPort,
  })
}

function idlePhase(phase: string): IdleGuestPhase {
  switch (phase) {
    case "stopped":
    case "starting":
    case "pausing":
    case "paused":
    case "error":
    case "crashed":
    case "missing":
      return phase
    default:
      return "crashed"
  }
}

async function replyFor(
  sandboxId: string | null,
  phase: string,
  text?: { stdout?: string; stderr?: string; exitCode?: number }
): Promise<HostGuestReply> {
  if (phase === "running") {
    if (sandboxId === null) {
      throw new Error("running sandbox is missing")
    }
    const { boundVncPort } = await import("@kompyutah/guest/runtime")
    const vncPort = await boundVncPort(sandboxId)
    if (vncPort === null) {
      throw new Error(`sandbox ${sandboxId} is running without a VNC port`)
    }
    return { sandboxId, phase: "running", vncPort, ...text }
  }
  return { sandboxId, phase: idlePhase(phase), ...text }
}

async function runtime(): Promise<GuestRuntime> {
  if (!started) started = await loadRuntime()
  return started
}

export async function answerMicrosandbox(
  request: HostGuestRequest
): Promise<HostGuestReply> {
  const { microsandboxName } = await import("@kompyutah/guest")
  const guest = await runtime()
  const sandboxId =
    "sandboxId" in request && request.sandboxId
      ? request.sandboxId
      : microsandboxName(request.desktopId)
  switch (request.action) {
    case "ensure-running": {
      const started = request.sandboxId
        ? await guest.resume(request.sandboxId, undefined, request.desktopId)
        : await guest.create({
            templateId: imageName(),
            userId: request.desktopId,
          })
      if (typeof started.vncPort !== "number") {
        throw new Error(
          `sandbox ${started.sandboxId} is running without a VNC port`
        )
      }
      return {
        sandboxId: started.sandboxId,
        phase: "running",
        vncPort: started.vncPort,
        ...(started.bootReason ? { stderr: started.bootReason } : {}),
      }
    }
    case "ensure-paused": {
      await guest.pause(sandboxId)
      return { sandboxId, phase: "paused" }
    }
    case "ensure-stopped": {
      await guest.kill(sandboxId)
      return { sandboxId, phase: "stopped" }
    }
    case "capture-snapshot": {
      const captured = await guest.snapshot(
        sandboxId,
        request.snapshotId ? { name: request.snapshotId } : undefined
      )
      const phase = await guest.observe(sandboxId)
      return replyFor(sandboxId, phase, { stdout: captured.snapshotId })
    }
    case "status": {
      const live = await guest.get(sandboxId)
      if (!live) return { sandboxId: null, phase: "missing" }
      return replyFor(live.sandboxId, live.state)
    }
    case "observe": {
      const phase = await guest.observe(sandboxId)
      return replyFor(sandboxId, phase)
    }
    case "shell": {
      let envs = request.envs ? { ...request.envs } : undefined
      const secretsToRedact: Array<{ name: string; value: string }> = []
      if (request.vaultLeaseId) {
        const { commandDigest, createVaultClient } =
          await import("@kompyutah/vault")
        const vaultUrl = process.env.VAULT_SERVICE_URL?.trim()
        const vaultToken = process.env.VAULT_SERVICE_TOKEN?.trim()
        if (!vaultUrl || !vaultToken) {
          throw new Error(
            "Vault service is not configured on host-agent (set VAULT_SERVICE_URL and VAULT_SERVICE_TOKEN)"
          )
        }
        const vault = createVaultClient({ url: vaultUrl, token: vaultToken })
        const redeemed = await vault.redeemLease(
          request.vaultLeaseId,
          request.desktopId,
          commandDigest(request.command)
        )
        if (redeemed.purpose !== "env") {
          throw new Error("Vault lease purpose mismatch for shell execution")
        }
        envs = { ...envs, ...redeemed.secrets }
        for (const [name, value] of Object.entries(redeemed.secrets)) {
          secretsToRedact.push({ name, value })
        }
      }
      const result = await guest.run(sandboxId, request.command, {
        desktopId: request.desktopId,
        ...(envs ? { envs } : {}),
        ...(request.stdin !== undefined ? { stdin: request.stdin } : {}),
        ...(request.timeoutMs !== undefined
          ? { timeoutMs: request.timeoutMs }
          : {}),
      })
      let stdout = result.stdout
      let stderr = result.stderr
      if (secretsToRedact.length > 0) {
        const { redactSecrets } = await import("@kompyutah/vault")
        stdout = redactSecrets(stdout, secretsToRedact)
        stderr = redactSecrets(stderr, secretsToRedact)
      }
      const phase = await guest.observe(sandboxId)
      return replyFor(sandboxId, phase, {
        stdout,
        stderr,
        exitCode: result.exitCode,
      })
    }
    case "vault-fill-login": {
      const { createVaultClient, matchesLoginWebsites, redactSecrets } =
        await import("@kompyutah/vault")
      const { buildFillLoginCommand, buildReadActiveUrlCommand } =
        await import("./vault-login-fill")
      const vaultUrl = process.env.VAULT_SERVICE_URL?.trim()
      const vaultToken = process.env.VAULT_SERVICE_TOKEN?.trim()
      if (!vaultUrl || !vaultToken) {
        throw new Error(
          "Vault service is not configured on host-agent (set VAULT_SERVICE_URL and VAULT_SERVICE_TOKEN)"
        )
      }
      const urlResult = await guest.run(
        sandboxId,
        buildReadActiveUrlCommand(),
        { desktopId: request.desktopId, timeoutMs: 15_000 }
      )
      const activeUrl = urlResult.stdout.trim()
      const vault = createVaultClient({ url: vaultUrl, token: vaultToken })
      const redeemed = await vault.redeemLease(
        request.vaultLeaseId,
        request.desktopId
      )
      if (redeemed.purpose !== "login") {
        throw new Error("Vault lease purpose mismatch for login fill")
      }
      const match = matchesLoginWebsites(activeUrl, redeemed.websites)
      if (!match.ok) {
        const phase = await guest.observe(sandboxId)
        return replyFor(sandboxId, phase, {
          stdout: "",
          stderr: match.reason,
          exitCode: 1,
        })
      }
      const fillResult = await guest.run(sandboxId, buildFillLoginCommand(), {
        desktopId: request.desktopId,
        stdin: JSON.stringify({
          expectedUrl: activeUrl,
          username: redeemed.username,
          password: redeemed.password,
          submit: Boolean(request.submit),
        }),
        timeoutMs: 20_000,
      })
      const phase = await guest.observe(sandboxId)
      const redactions = [{ name: "PASSWORD", value: redeemed.password }]
      return replyFor(sandboxId, phase, {
        stdout: redactSecrets(match.host, redactions),
        stderr: redactSecrets(fillResult.stderr, redactions),
        exitCode: fillResult.exitCode,
      })
    }
    case "screenshot": {
      const png = await guest.screenshot(sandboxId, request.desktopId)
      const phase = await guest.observe(sandboxId)
      return replyFor(sandboxId, phase, { stdout: png })
    }
    case "read-file": {
      const text = await guest.readFile(
        sandboxId,
        request.path,
        request.desktopId
      )
      const phase = await guest.observe(sandboxId)
      return replyFor(sandboxId, phase, { stdout: text })
    }
    case "write-file": {
      await guest.writeFile(
        sandboxId,
        request.path,
        request.content,
        request.desktopId
      )
      const phase = await guest.observe(sandboxId)
      return replyFor(sandboxId, phase, { stdout: "", exitCode: 0 })
    }
    case "restore-snapshot": {
      const created = await guest.restore({
        snapshotId: request.snapshotId,
        userId: request.desktopId,
      })
      if (typeof created.vncPort !== "number") {
        throw new Error(
          `sandbox ${created.sandboxId} is running without a VNC port`
        )
      }
      return {
        sandboxId: created.sandboxId,
        phase: "running",
        vncPort: created.vncPort,
      }
    }
    case "delete-snapshot": {
      const removed = await guest.deleteSnapshot(request.snapshotId)
      return {
        sandboxId: null,
        phase: "stopped",
        stdout: removed ? "true" : "false",
        exitCode: removed ? 0 : 1,
      }
    }
    case "upgrade": {
      if (!guest.upgrade) {
        throw new Error("guest runtime does not support upgrade")
      }
      const upgraded = await guest.upgrade(sandboxId, request.desktopId)
      if (typeof upgraded.vncPort !== "number") {
        throw new Error(
          `sandbox ${upgraded.sandboxId} is running without a VNC port`
        )
      }
      return {
        sandboxId: upgraded.sandboxId,
        phase: "running",
        vncPort: upgraded.vncPort,
      }
    }
    default: {
      const unreachable: never = request
      return unreachable
    }
  }
}
