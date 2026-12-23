import { randomUUID } from "node:crypto"

import type { HostGuestReply, HostGuestRequest } from "@kompyutah/domain"

import { microsandboxVncUrl } from "./address"
import {
  DesktopRuntimeError,
  type DesktopCommandResult,
  type DesktopRuntime,
  type DesktopSandboxRef,
  type ObservedSandbox,
} from "./types"

export function sandboxRefFromHostReply(reply: HostGuestReply): {
  sandboxId: string
  vncPort: number
} {
  if (reply.phase !== "running") {
    throw new DesktopRuntimeError(
      "Host agent did not return a running desktop",
      502,
      "DESKTOP_RUNTIME_ERROR"
    )
  }
  return { sandboxId: reply.sandboxId, vncPort: reply.vncPort }
}

const NOT_CONFIGURED = {
  status: 503 as const,
  code: "HOST_AGENT_NOT_CONFIGURED",
  message: "The host agent is not available.",
}

function observedPhase(phase: string): ObservedSandbox {
  switch (phase) {
    case "running":
    case "paused":
    case "stopped":
    case "crashed":
    case "missing":
      return phase
    case "starting":
    case "pausing":
      return "running"
    default:
      return "crashed"
  }
}

function commandResult(reply: HostGuestReply): DesktopCommandResult {
  return {
    stdout: reply.stdout ?? "",
    stderr: reply.stderr ?? "",
    exitCode: reply.exitCode ?? 0,
  }
}

function snapshotIdOf(reply: HostGuestReply): string {
  const snapshotId = reply.stdout
  if (!snapshotId) {
    throw new DesktopRuntimeError(
      "Host agent did not return a snapshot id",
      502,
      "DESKTOP_RUNTIME_ERROR"
    )
  }
  return snapshotId
}

export function createHostRpcMethods(input: {
  ask: (request: HostGuestRequest) => Promise<HostGuestReply>
  desktopIdForUser: (userId: string) => Promise<string>
  desktopIdForSandbox: (sandboxId: string) => Promise<string>
  vncHost: string
}): DesktopRuntime {
  const { ask } = input

  return {
    kind: "microsandbox",
    isConfigured: () => true,
    notConfigured: NOT_CONFIGURED,
    async create(createInput) {
      const desktopId = await input.desktopIdForUser(createInput.userId)
      const reply = await ask({
        commandId: randomUUID(),
        desktopId,
        action: "ensure-running",
      })
      return {
        ...sandboxRefFromHostReply(reply),
        ...(reply.stderr ? { bootReason: reply.stderr } : {}),
      }
    },
    async restore(restoreInput) {
      const desktopId = await input.desktopIdForUser(restoreInput.userId)
      const reply = await ask({
        commandId: randomUUID(),
        desktopId,
        action: "restore-snapshot",
        snapshotId: restoreInput.snapshotId,
      })
      return sandboxRefFromHostReply(reply)
    },
    async get(sandboxId) {
      const desktopId = await input.desktopIdForSandbox(sandboxId)
      const reply = await ask({
        commandId: randomUUID(),
        desktopId,
        sandboxId,
        action: "status",
      })
      if (reply.sandboxId === null || reply.phase === "missing") return null
      if (reply.phase === "running") {
        return { sandboxId: reply.sandboxId, state: "running" }
      }
      if (
        reply.phase === "paused" ||
        reply.phase === "stopped" ||
        reply.phase === "crashed"
      ) {
        return { sandboxId: reply.sandboxId, state: "paused" }
      }
      return null
    },
    async observe(sandboxId) {
      const desktopId = await input.desktopIdForSandbox(sandboxId)
      const reply = await ask({
        commandId: randomUUID(),
        desktopId,
        sandboxId,
        action: "observe",
      })
      return observedPhase(reply.phase)
    },
    async resume(sandboxId): Promise<DesktopSandboxRef> {
      const desktopId = await input.desktopIdForSandbox(sandboxId)
      const reply = await ask({
        commandId: randomUUID(),
        desktopId,
        sandboxId,
        action: "ensure-running",
      })
      return {
        ...sandboxRefFromHostReply(reply),
        ...(reply.stderr ? { bootReason: reply.stderr } : {}),
      }
    },
    async pause(sandboxId) {
      const desktopId = await input.desktopIdForSandbox(sandboxId)
      await ask({
        commandId: randomUUID(),
        desktopId,
        sandboxId,
        action: "ensure-paused",
      })
    },
    async kill(sandboxId, desktopId) {
      const id = desktopId ?? (await input.desktopIdForSandbox(sandboxId))
      await ask({
        commandId: randomUUID(),
        desktopId: id,
        sandboxId,
        action: "ensure-stopped",
      })
    },
    async upgrade(sandboxId, desktopId) {
      const id = desktopId ?? (await input.desktopIdForSandbox(sandboxId))
      const reply = await ask({
        commandId: randomUUID(),
        desktopId: id,
        sandboxId,
        action: "upgrade",
      })
      return sandboxRefFromHostReply(reply)
    },
    vncUrl(sandboxId, _domain, options) {
      return microsandboxVncUrl(sandboxId, input.vncHost, options)
    },
    async snapshot(sandboxId, options) {
      const desktopId = await input.desktopIdForSandbox(sandboxId)
      const reply = await ask({
        commandId: randomUUID(),
        desktopId,
        sandboxId,
        action: "capture-snapshot",
        ...(options?.name ? { snapshotId: options.name } : {}),
      })
      const snapshotId = snapshotIdOf(reply)
      return { snapshotId, names: [snapshotId] }
    },
    async deleteSnapshot(snapshotId) {
      const reply = await ask({
        commandId: randomUUID(),
        desktopId: snapshotId,
        action: "delete-snapshot",
        snapshotId,
      })
      return reply.stdout === "true"
    },
    async run(sandboxId, command, options) {
      const desktopId =
        options?.desktopId ?? (await input.desktopIdForSandbox(sandboxId))
      const reply = await ask({
        commandId: randomUUID(),
        desktopId,
        sandboxId,
        action: "shell",
        command,
        ...(options?.envs ? { envs: options.envs } : {}),
        ...(options?.stdin !== undefined ? { stdin: options.stdin } : {}),
        ...(options?.timeoutMs !== undefined
          ? { timeoutMs: options.timeoutMs }
          : {}),
        ...(options?.vaultLeaseId
          ? { vaultLeaseId: options.vaultLeaseId }
          : {}),
      })
      return commandResult(reply)
    },
    async vaultFillLogin(sandboxId, fillInput) {
      const desktopId =
        fillInput.desktopId ?? (await input.desktopIdForSandbox(sandboxId))
      const reply = await ask({
        commandId: randomUUID(),
        desktopId,
        sandboxId,
        action: "vault-fill-login",
        vaultLeaseId: fillInput.vaultLeaseId,
        ...(fillInput.submit !== undefined ? { submit: fillInput.submit } : {}),
      })
      return {
        ok: (reply.exitCode ?? 1) === 0,
        ...(reply.stdout ? { host: reply.stdout } : {}),
        message: reply.stderr || reply.stdout || "Login fill completed",
      }
    },
    async readFile(sandboxId, path, desktopId) {
      const id = desktopId ?? (await input.desktopIdForSandbox(sandboxId))
      const reply = await ask({
        commandId: randomUUID(),
        desktopId: id,
        sandboxId,
        action: "read-file",
        path,
      })
      return reply.stdout ?? ""
    },
    async writeFile(sandboxId, path, content) {
      const desktopId = await input.desktopIdForSandbox(sandboxId)
      await ask({
        commandId: randomUUID(),
        desktopId,
        sandboxId,
        action: "write-file",
        path,
        content,
      })
    },
    async screenshot(sandboxId) {
      const desktopId = await input.desktopIdForSandbox(sandboxId)
      const reply = await ask({
        commandId: randomUUID(),
        desktopId,
        sandboxId,
        action: "screenshot",
      })
      if (!reply.stdout) {
        throw new DesktopRuntimeError(
          "Host agent did not return a screenshot",
          502,
          "DESKTOP_RUNTIME_ERROR"
        )
      }
      return reply.stdout
    },
  }
}
