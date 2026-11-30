import "server-only"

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

export async function createSandbox(options: {
  templateId: string
  userId: string
}): Promise<{ sandboxId: string; domain?: string }> {
  const response = await fetch(`${baseApiUrl()}/sandboxes`, {
    method: "POST",
    headers: apiHeaders(),
    body: JSON.stringify({
      templateID: options.templateId,
      timeout: 3600,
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
  return {
    sandboxId: extractSandboxId(payload),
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
  sandboxId: string
): Promise<{ sandboxId: string; domain?: string }> {
  const response = await fetch(
    `${baseApiUrl()}/sandboxes/${encodeURIComponent(sandboxId)}/resume`,
    {
      method: "POST",
      headers: apiHeaders(),
      body: JSON.stringify({ timeout: 3600 }),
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

export function buildVncUrl(sandboxId: string, domain?: string): string | null {
  const override = env.E2B_SANDBOX_URL.trim().replace(/\/$/, "")
  if (override) {
    return `${override}/vnc.html?autoconnect=true&resize=scale`
  }
  if (domain) {
    return `https://6080-${sandboxId}.${domain}/vnc.html?autoconnect=true&resize=scale`
  }
  return null
}
