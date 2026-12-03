import "server-only"

import { CommandExitError, Sandbox } from "e2b"

import { env } from "@/server/env"

export class E2BError extends Error {
  status: number
  code: string

  constructor(message: string, status = 502, code = "E2B_ERROR") {
    super(message)
    this.name = "E2BError"
    this.status = status
    this.code = code
  }
}

export function isE2BConfigured(): boolean {
  return Boolean(env.E2B_API_URL.trim() && env.E2B_API_KEY.trim())
}

function baseApiUrl(): string {
  const raw = env.E2B_API_URL.trim().replace(/\/$/, "")
  if (!raw) {
    throw new E2BError(
      "E2B_API_URL is not configured",
      503,
      "E2B_NOT_CONFIGURED"
    )
  }
  return raw
}

function apiHeaders(): Record<string, string> {
  const key = env.E2B_API_KEY.trim()
  if (!key) {
    throw new E2BError(
      "E2B_API_KEY is not configured",
      503,
      "E2B_NOT_CONFIGURED"
    )
  }
  return {
    "Content-Type": "application/json",
    "X-API-KEY": key,
  }
}

async function parseErrorMessage(response: Response): Promise<string> {
  const text = await response.text().catch(() => "")
  if (!text) return `E2B API responded with HTTP ${response.status}`
  try {
    const json = JSON.parse(text) as { message?: string; error?: string }
    return json.message || json.error || text
  } catch {
    return text
  }
}

type RawSandboxPayload = {
  sandboxID?: string
  sandboxId?: string
  domain?: string
  state?: string
}

function extractSandboxId(payload: RawSandboxPayload): string {
  const id = payload.sandboxID || payload.sandboxId
  if (!id) {
    throw new E2BError(
      "E2B API response missing sandboxID",
      502,
      "E2B_INVALID_RESPONSE"
    )
  }
  return id
}

type RawSnapshotPayload = {
  snapshotID?: string
  snapshotId?: string
  names?: string[]
}

function buildAgentHostname(userId: string): string {
  const sanitized = userId
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
  const suffix = sanitized || "default"
  return `agent-user-${suffix}`.slice(0, 63).replace(/-+$/, "")
}

async function setSandboxHostname(
  sandboxId: string,
  userId: string
): Promise<void> {
  const nextHost = buildAgentHostname(userId)
  try {
    const sandbox = await connectSandbox(sandboxId)
    await sandbox.commands.run(
      `hostname ${nextHost} && printf '%s\\n' ${nextHost} > /etc/hostname && (grep -q '^127\\.0\\.1\\.1' /etc/hosts && sed -i 's/^127\\.0\\.1\\.1.*/127.0.1.1\\t${nextHost}/' /etc/hosts || printf '127.0.1.1\\t%s\\n' ${nextHost} >> /etc/hosts)`,
      { user: "root", timeoutMs: 10_000 }
    )
  } catch (error) {
    console.warn(
      `Failed to set hostname ${nextHost} for sandbox ${sandboxId}:`,
      error
    )
  }
}

export async function createSandbox(options: {
  templateId: string
  userId: string
  timeoutSeconds?: number
}): Promise<{ sandboxId: string; domain?: string }> {
  const response = await fetch(`${baseApiUrl()}/sandboxes`, {
    method: "POST",
    headers: apiHeaders(),
    body: JSON.stringify({
      templateID: options.templateId,
      timeout: options.timeoutSeconds ?? 3600,
      autoPause: true,
      metadata: {
        userId: options.userId,
        product: "kompyutah",
      },
    }),
  })

  if (!response.ok) {
    throw new E2BError(
      await parseErrorMessage(response),
      response.status >= 500 ? 502 : response.status,
      "E2B_CREATE_FAILED"
    )
  }

  const payload = (await response.json()) as RawSandboxPayload
  const sandboxId = extractSandboxId(payload)
  await setSandboxHostname(sandboxId, options.userId)
  return {
    sandboxId,
    domain: payload.domain,
  }
}

export async function getSandbox(
  sandboxId: string
): Promise<{ sandboxId: string; state: "running" | "paused" } | null> {
  const response = await fetch(
    `${baseApiUrl()}/sandboxes/${encodeURIComponent(sandboxId)}`,
    {
      method: "GET",
      headers: apiHeaders(),
    }
  )

  if (response.status === 404) {
    return null
  }

  if (!response.ok) {
    throw new E2BError(
      await parseErrorMessage(response),
      response.status >= 500 ? 502 : response.status,
      "E2B_GET_FAILED"
    )
  }

  const payload = (await response.json()) as RawSandboxPayload
  return {
    sandboxId: extractSandboxId(payload),
    state: payload.state === "paused" ? "paused" : "running",
  }
}

export async function resumeSandbox(
  sandboxId: string,
  timeoutSeconds = 3600
): Promise<{ sandboxId: string; domain?: string }> {
  const response = await fetch(
    `${baseApiUrl()}/sandboxes/${encodeURIComponent(sandboxId)}/resume`,
    {
      method: "POST",
      headers: apiHeaders(),
      body: JSON.stringify({ timeout: timeoutSeconds }),
    }
  )

  if (!response.ok) {
    throw new E2BError(
      await parseErrorMessage(response),
      response.status >= 500 ? 502 : response.status,
      "E2B_RESUME_FAILED"
    )
  }

  const payload = (await response.json()) as RawSandboxPayload
  return {
    sandboxId: extractSandboxId(payload),
    domain: payload.domain,
  }
}

export async function pauseSandbox(sandboxId: string): Promise<void> {
  const response = await fetch(
    `${baseApiUrl()}/sandboxes/${encodeURIComponent(sandboxId)}/pause`,
    {
      method: "POST",
      headers: apiHeaders(),
    }
  )

  if (!response.ok) {
    throw new E2BError(
      await parseErrorMessage(response),
      response.status >= 500 ? 502 : response.status,
      "E2B_PAUSE_FAILED"
    )
  }
}

function buildSandboxPortUrl(
  sandboxId: string,
  port: number,
  override: string
): string {
  const url = new URL(override)
  const host =
    url.hostname === "127.0.0.1"
      ? "localhost"
      : /^\d{1,3}(\.\d{1,3}){3}$/.test(url.hostname)
        ? `${url.hostname}.sslip.io`
        : url.hostname
  const prefix = `${port}-${sandboxId}.`
  url.hostname = host.startsWith(prefix) ? host : `${prefix}${host}`
  return url.toString().replace(/\/$/, "")
}

export function buildVncUrl(
  sandboxId: string,
  domain?: string,
  options?: { viewOnly?: boolean }
): string | null {
  const viewOnlyQuery = options?.viewOnly ? "&view_only=true" : ""
  const override = env.E2B_SANDBOX_URL.trim().replace(/\/$/, "")
  if (override) {
    try {
      const base = buildSandboxPortUrl(sandboxId, 6080, override)
      return `${base}/vnc.html?autoconnect=true&resize=scale${viewOnlyQuery}`
    } catch {
      return `${override}/vnc.html?autoconnect=true&resize=scale${viewOnlyQuery}`
    }
  }
  if (domain) {
    return `https://6080-${sandboxId}.${domain}/vnc.html?autoconnect=true&resize=scale${viewOnlyQuery}`
  }
  return null
}

export async function createSandboxSnapshot(
  sandboxId: string,
  options?: { name?: string; mode?: "full" | "filesystem" }
): Promise<{ snapshotId: string; names: string[] }> {
  const response = await fetch(
    `${baseApiUrl()}/sandboxes/${encodeURIComponent(sandboxId)}/snapshots`,
    {
      method: "POST",
      headers: apiHeaders(),
      body: JSON.stringify({
        ...(options?.name ? { name: options.name } : {}),
        memory: options?.mode !== "filesystem",
      }),
    }
  )

  if (!response.ok) {
    throw new E2BError(
      await parseErrorMessage(response),
      response.status >= 500 ? 502 : response.status,
      "E2B_SNAPSHOT_FAILED"
    )
  }

  const payload = (await response.json()) as RawSnapshotPayload
  const snapshotId = payload.snapshotID || payload.snapshotId
  if (!snapshotId) {
    throw new E2BError(
      "E2B API response missing snapshotID",
      502,
      "E2B_INVALID_RESPONSE"
    )
  }
  return {
    snapshotId,
    names: Array.isArray(payload.names) ? payload.names : [snapshotId],
  }
}

export async function deleteSandboxSnapshot(
  snapshotId: string
): Promise<boolean> {
  const response = await fetch(
    `${baseApiUrl()}/templates/${encodeURIComponent(snapshotId)}`,
    {
      method: "DELETE",
      headers: apiHeaders(),
    }
  )

  if (response.status === 404) {
    return false
  }

  if (!response.ok) {
    throw new E2BError(
      await parseErrorMessage(response),
      response.status >= 500 ? 502 : response.status,
      "E2B_SNAPSHOT_DELETE_FAILED"
    )
  }

  return true
}

export async function killSandbox(sandboxId: string): Promise<void> {
  const response = await fetch(
    `${baseApiUrl()}/sandboxes/${encodeURIComponent(sandboxId)}`,
    {
      method: "DELETE",
      headers: apiHeaders(),
    }
  )

  if (response.status === 404) {
    return
  }

  if (!response.ok) {
    throw new E2BError(
      await parseErrorMessage(response),
      response.status >= 500 ? 502 : response.status,
      "E2B_KILL_FAILED"
    )
  }
}

async function connectSandbox(sandboxId: string): Promise<Sandbox> {
  const apiUrl = env.E2B_API_URL.trim().replace(/\/$/, "")
  const sandboxUrl = env.E2B_SANDBOX_URL.trim().replace(/\/$/, "")
  const apiKey = env.E2B_API_KEY.trim()

  if (!apiKey || !apiUrl) {
    throw new E2BError(
      "E2B runtime is not configured",
      503,
      "E2B_NOT_CONFIGURED"
    )
  }

  let resolvedSandboxUrl = sandboxUrl
  if (sandboxUrl) {
    try {
      resolvedSandboxUrl = buildSandboxPortUrl(sandboxId, 49983, sandboxUrl)
    } catch {
      resolvedSandboxUrl = sandboxUrl
    }
  }

  return Sandbox.connect(sandboxId, {
    apiKey,
    apiUrl,
    ...(resolvedSandboxUrl ? { sandboxUrl: resolvedSandboxUrl } : {}),
  })
}

function wrapWithDesktopSessionEnv(command: string): string {
  return [
    "if [ -f /tmp/kompyutah-session.env ]; then . /tmp/kompyutah-session.env; fi",
    "export MISE_YES=1",
    'export PATH="$HOME/.local/share/mise/shims:$HOME/.local/bin:$PATH"',
    command,
  ].join("\n")
}

export async function runSandboxCommand(
  sandboxId: string,
  command: string,
  options?: { timeoutMs?: number }
): Promise<{ stdout: string; stderr: string; exitCode: number }> {
  const sandbox = await connectSandbox(sandboxId)
  try {
    const result = await sandbox.commands.run(
      wrapWithDesktopSessionEnv(command),
      {
        envs: { DISPLAY: ":99" },
        timeoutMs: options?.timeoutMs ?? 30_000,
      }
    )
    return {
      stdout: result.stdout,
      stderr: result.stderr,
      exitCode: result.exitCode,
    }
  } catch (error) {
    if (error instanceof CommandExitError) {
      return {
        stdout: error.stdout,
        stderr: error.stderr,
        exitCode: error.exitCode,
      }
    }
    throw error
  }
}

export async function runSandboxCommandWithStdin(
  sandboxId: string,
  command: string,
  stdin: string,
  options?: { timeoutMs?: number; envs?: Record<string, string> }
): Promise<{ stdout: string; stderr: string; exitCode: number }> {
  const sandbox = await connectSandbox(sandboxId)
  try {
    const handle = await sandbox.commands.run(
      wrapWithDesktopSessionEnv(command),
      {
        background: true,
        stdin: true,
        envs: { DISPLAY: ":99", ...options?.envs },
        timeoutMs: options?.timeoutMs ?? 30_000,
      }
    )
    await handle.sendStdin(stdin)
    await handle.closeStdin()
    const result = await handle.wait()
    return {
      stdout: result.stdout,
      stderr: result.stderr,
      exitCode: result.exitCode,
    }
  } catch (error) {
    if (error instanceof CommandExitError) {
      return {
        stdout: error.stdout,
        stderr: error.stderr,
        exitCode: error.exitCode,
      }
    }
    throw new Error("sandbox command failed")
  }
}

export async function readSandboxFile(
  sandboxId: string,
  path: string
): Promise<string> {
  const sandbox = await connectSandbox(sandboxId)
  return sandbox.files.read(path)
}

export async function writeSandboxFile(
  sandboxId: string,
  path: string,
  content: string
): Promise<void> {
  const sandbox = await connectSandbox(sandboxId)
  await sandbox.files.write(path, content)
}

export async function captureSandboxScreenshot(
  sandboxId: string
): Promise<string> {
  const sandbox = await connectSandbox(sandboxId)
  await sandbox.commands.run("scrot -o /tmp/kompyutah-shot.png", {
    envs: { DISPLAY: ":99" },
    timeoutMs: 15_000,
  })
  const bytes = await sandbox.files.read("/tmp/kompyutah-shot.png", {
    format: "bytes",
  })
  return Buffer.from(bytes).toString("base64")
}
