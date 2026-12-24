import type { ObservedSandbox } from "@kompyutah/domain"

export const DESKTOP_RUNTIMES = ["e2b", "microsandbox"] as const
export type DesktopRuntimeKind = (typeof DESKTOP_RUNTIMES)[number]

export type DesktopSandboxRef = {
  sandboxId: string
  domain?: string
  vncPort?: number
  bootReason?: string
}
export type DesktopSandboxState = "running" | "paused"
export type { ObservedSandbox }
export type DesktopCommandResult = {
  stdout: string
  stderr: string
  exitCode: number
}

export class DesktopRuntimeError extends Error {
  readonly status: number
  readonly code: string

  constructor(message: string, status = 502, code = "DESKTOP_RUNTIME_ERROR") {
    super(message)
    this.name = "DesktopRuntimeError"
    this.status = status
    this.code = code
  }
}

export function parseDesktopRuntime(
  raw: string | undefined
): DesktopRuntimeKind {
  const trimmed = (raw ?? "").trim()
  if (!trimmed || trimmed === "microsandbox") {
    return "microsandbox"
  }
  if (trimmed === "e2b") {
    return "e2b"
  }
  throw new DesktopRuntimeError(
    `Unknown desktop runtime: ${trimmed}`,
    500,
    "DESKTOP_RUNTIME_UNKNOWN"
  )
}

export type DesktopRuntime = {
  readonly kind: DesktopRuntimeKind
  isConfigured(): boolean
  readonly notConfigured: { status: 503; code: string; message: string }
  create(input: {
    templateId: string
    userId: string
    timeoutSeconds?: number
  }): Promise<DesktopSandboxRef>
  restore(input: {
    snapshotId: string
    userId: string
    timeoutSeconds?: number
  }): Promise<DesktopSandboxRef>
  get(
    sandboxId: string
  ): Promise<{ sandboxId: string; state: DesktopSandboxState } | null>
  observe(sandboxId: string): Promise<ObservedSandbox>
  resume(
    sandboxId: string,
    timeoutSeconds?: number,
    desktopId?: string
  ): Promise<DesktopSandboxRef>
  pause(sandboxId: string): Promise<void>
  kill(sandboxId: string, desktopId?: string): Promise<void>
  upgrade?(sandboxId: string, desktopId?: string): Promise<DesktopSandboxRef>
  vncUrl(
    sandboxId: string,
    domain?: string,
    options?: { viewOnly?: boolean; port?: number }
  ): string | null
  snapshot(
    sandboxId: string,
    options?: { name?: string; mode?: "full" | "filesystem" }
  ): Promise<{ snapshotId: string; names: string[] }>
  deleteSnapshot(snapshotId: string): Promise<boolean>
  run(
    sandboxId: string,
    command: string,
    options?: {
      timeoutMs?: number
      stdin?: string
      envs?: Record<string, string>
      vaultLeaseId?: string
      desktopId?: string
    }
  ): Promise<DesktopCommandResult>
  vaultFillLogin?(
    sandboxId: string,
    input: {
      vaultLeaseId: string
      submit?: boolean
      desktopId?: string
    }
  ): Promise<{ ok: boolean; host?: string; message: string }>
  readFile(sandboxId: string, path: string, desktopId?: string): Promise<string>
  writeFile(
    sandboxId: string,
    path: string,
    content: string,
    desktopId?: string
  ): Promise<void>
  screenshot(sandboxId: string, desktopId?: string): Promise<string>
}
