import "server-only"

import { randomUUID } from "node:crypto"

import type { HostGuestReply } from "@kompyutah/domain"
import { eq } from "drizzle-orm"

import { db } from "@/server/db"
import { desktop } from "@/server/db/schema"
import { env } from "@/server/env"

import { askHost } from "./host-rpc"
import { microsandboxVncUrl } from "./microsandbox-address"
import {
  DesktopRuntimeError,
  type DesktopCommandResult,
  type DesktopRuntime,
  type DesktopSandboxRef,
  type ObservedSandbox,
} from "./types"

const NOT_CONFIGURED = {
  status: 503 as const,
  code: "HOST_AGENT_NOT_CONFIGURED",
  message: "The host agent is not available.",
}

function unsupported(method: string): never {
  throw new DesktopRuntimeError(
    `${method} is not a host RPC`,
    502,
    "DESKTOP_RUNTIME_ERROR"
  )
}

async function desktopIdForUser(userId: string): Promise<string> {
  const [row] = await db
    .select({ id: desktop.id })
    .from(desktop)
    .where(eq(desktop.userId, userId))
    .limit(1)
  if (!row) {
    throw new DesktopRuntimeError(
      "No desktop row for this user",
      502,
      "DESKTOP_RUNTIME_ERROR"
    )
  }
  return row.id
}

async function desktopIdForSandbox(sandboxId: string): Promise<string> {
  const [row] = await db
    .select({ id: desktop.id })
    .from(desktop)
    .where(eq(desktop.sandboxId, sandboxId))
    .limit(1)
  if (!row) {
    throw new DesktopRuntimeError(
      "No desktop row for this sandbox",
      502,
      "DESKTOP_RUNTIME_ERROR"
    )
  }
  return row.id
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

function requireSandbox(reply: HostGuestReply): string {
  if (reply.sandboxId === null) {
    throw new DesktopRuntimeError(
      "Host agent did not return a sandbox",
      502,
      "DESKTOP_RUNTIME_ERROR"
    )
  }
  return reply.sandboxId
}

function commandResult(reply: HostGuestReply): DesktopCommandResult {
  return {
    stdout: reply.stdout ?? "",
    stderr: reply.stderr ?? "",
    exitCode: reply.exitCode ?? 0,
  }
}

export function createHostRpcRuntime(): DesktopRuntime {
  return {
    kind: "microsandbox",
    isConfigured: () => true,
    notConfigured: NOT_CONFIGURED,
    async create(input) {
      const desktopId = await desktopIdForUser(input.userId)
      const reply = await askHost({
        commandId: randomUUID(),
        desktopId,
        action: "ensure-running",
      })
      return { sandboxId: requireSandbox(reply) }
    },
    async restore() {
      return unsupported("restore")
    },
    async get(sandboxId) {
      const desktopId = await desktopIdForSandbox(sandboxId)
      const reply = await askHost({
        commandId: randomUUID(),
        desktopId,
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
      const desktopId = await desktopIdForSandbox(sandboxId)
      const reply = await askHost({
        commandId: randomUUID(),
        desktopId,
        action: "observe",
      })
      return observedPhase(reply.phase)
    },
    async resume(sandboxId): Promise<DesktopSandboxRef> {
      const desktopId = await desktopIdForSandbox(sandboxId)
      const reply = await askHost({
        commandId: randomUUID(),
        desktopId,
        action: "ensure-running",
      })
      return { sandboxId: requireSandbox(reply) }
    },
    async pause(sandboxId) {
      const desktopId = await desktopIdForSandbox(sandboxId)
      await askHost({
        commandId: randomUUID(),
        desktopId,
        action: "ensure-paused",
      })
    },
    async kill(sandboxId) {
      const desktopId = await desktopIdForSandbox(sandboxId)
      await askHost({
        commandId: randomUUID(),
        desktopId,
        action: "ensure-stopped",
      })
    },
    vncUrl(sandboxId, _domain, options) {
      return microsandboxVncUrl(sandboxId, env.MICROSANDBOX_VNC_HOST, options)
    },
    async snapshot(sandboxId, options) {
      const desktopId = await desktopIdForSandbox(sandboxId)
      const reply = await askHost({
        commandId: randomUUID(),
        desktopId,
        action: "capture-snapshot",
        ...(options?.name ? { snapshotId: options.name } : {}),
      })
      const snapshotId = reply.stdout
      if (!snapshotId) {
        throw new DesktopRuntimeError(
          "Host agent did not return a snapshot id",
          502,
          "DESKTOP_RUNTIME_ERROR"
        )
      }
      return { snapshotId, names: [snapshotId] }
    },
    async deleteSnapshot() {
      return unsupported("deleteSnapshot")
    },
    async run(sandboxId, command) {
      const desktopId = await desktopIdForSandbox(sandboxId)
      const reply = await askHost({
        commandId: randomUUID(),
        desktopId,
        action: "shell",
        command,
      })
      return commandResult(reply)
    },
    async readFile() {
      return unsupported("readFile")
    },
    async writeFile() {
      return unsupported("writeFile")
    },
    async screenshot() {
      return unsupported("screenshot")
    },
  }
}
