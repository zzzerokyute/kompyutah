import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http"
import type { AddressInfo } from "node:net"
import { connect, StringCodec, type Msg } from "nats"
import { WebSocket } from "ws"

import { factDesktopSubject, natsConnectOptions } from "@kompyutah/contracts"
import { shouldAttachDesktopStream } from "@kompyutah/domain"

import {
  handleVncUpgrade,
  headersFromNode,
  parseDesktopFact,
  vncUpstreamWebSocketUrl,
  type DesktopFact,
  type VncProxyDecision,
} from "@kompyutah/desktop/server"

const encoder = new TextEncoder()
const sc = StringCodec()

export type EventAuth =
  | {
      ok: true
      desktopId: string | null
      ownerUserId: string
      readOnly: boolean
      viewerUserId: string
      organizationId: string | null
    }
  | { ok: false; status: number; code: string; message: string }

export type RealtimeDeps = {
  port: number
  vnc: "dial" | "fake"
  appOrigin: string
  authorizeEvents: (input: {
    headers: Headers
    desktopId: string | undefined
    organizationId: string | undefined
  }) => Promise<EventAuth>
  syncPayload: (input: {
    desktopId: string
    ownerUserId: string
    organizationId: string | null
    readOnly: boolean
    viewerUserId: string
  }) => Promise<unknown>
  authorizeVnc: (
    desktopId: string,
    headers: Headers
  ) => Promise<VncProxyDecision>
  noteInput?: (desktopId: string, at: Date) => void
  natsServers?: string
}

type SseClient = {
  desktopId: string
  viewerUserId: string
  ownerUserId: string
  seenAuditIds: Set<string>
  write: (chunk: Uint8Array) => void
  buffer: DesktopFact[]
  live: boolean
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function formatSseEvent(event: string, data: unknown): Uint8Array {
  return encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
}

function queryValue(url: URL, key: string): string | undefined {
  const value = url.searchParams.get(key)?.trim()
  return value ? value : undefined
}

function rememberSyncAudits(payload: unknown, seen: Set<string>): void {
  if (!isRecord(payload) || !Array.isArray(payload.auditLogs)) return
  for (const entry of payload.auditLogs) {
    if (isRecord(entry) && typeof entry.id === "string") seen.add(entry.id)
  }
}

function viewerDesktop(
  desktop: Record<string, unknown>,
  viewerUserId: string
): Record<string, unknown> {
  const viewerHolding =
    desktop.takeoverActive === true && desktop.takeoverByUserId === viewerUserId
  const raw = desktop.vncUrl
  if (typeof raw !== "string") return desktop
  try {
    const parsed = new URL(raw)
    if (viewerHolding) parsed.searchParams.delete("view_only")
    else parsed.searchParams.set("view_only", "true")
    return { ...desktop, vncUrl: parsed.toString() }
  } catch {
    return desktop
  }
}

function writeFact(client: SseClient, fact: DesktopFact): void {
  if (fact.type === "audit") {
    const id = fact.entry.id
    if (typeof id === "string") {
      if (client.seenAuditIds.has(id)) return
      client.seenAuditIds.add(id)
    }
    client.write(formatSseEvent("audit", fact.entry))
    return
  }
  if (fact.type === "desktop") {
    client.write(
      formatSseEvent(
        "desktop",
        viewerDesktop(fact.desktop, client.viewerUserId)
      )
    )
    return
  }
  if (fact.type === "snapshots") {
    client.write(formatSseEvent("snapshots", fact.snapshots))
    return
  }
  client.write(
    formatSseEvent(
      "help",
      helpForViewer(fact.pending, client.viewerUserId, client.ownerUserId)
    )
  )
}

function helpForViewer(
  pending: unknown,
  viewerUserId: string,
  ownerUserId: string
): unknown {
  if (viewerUserId === ownerUserId || !Array.isArray(pending)) return pending
  return pending.map((item) =>
    isRecord(item) ? { ...item, approval: null } : item
  )
}

function corsHeaders(origin: string): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Credentials": "true",
    Vary: "Origin",
  }
}

function sendJson(
  res: ServerResponse,
  status: number,
  body: unknown,
  extra: Record<string, string>
): void {
  const payload = JSON.stringify(body)
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(payload),
    ...extra,
  })
  res.end(payload)
}

export async function startRealtime(deps: RealtimeDeps): Promise<{
  port: number
  close: () => Promise<void>
}> {
  const clients = new Set<SseClient>()
  const override = deps.natsServers?.trim()
  const nc = await connect(
    natsConnectOptions(override && override.length > 0 ? override : undefined)
  )
  const subscription = nc.subscribe("fact.desktop.*")

  const deliver = (message: Msg) => {
    let payload: unknown
    try {
      payload = JSON.parse(sc.decode(message.data))
    } catch {
      return
    }
    const fact = parseDesktopFact(payload)
    if (!fact) return
    let subject: string
    try {
      subject = factDesktopSubject(fact.desktopId)
    } catch {
      return
    }
    if (message.subject !== subject) return
    for (const client of clients) {
      if (client.desktopId !== fact.desktopId) continue
      if (!client.live) {
        client.buffer.push(fact)
        continue
      }
      writeFact(client, fact)
    }
  }

  const fanout = (async () => {
    for await (const message of subscription) deliver(message)
  })()
  void fanout

  const server = createServer((req, res) => {
    void handleRequest(req, res)
  })

  server.on("upgrade", (req, socket, head) => {
    void handleVncUpgrade(req, socket, head, {
      authorize: deps.authorizeVnc,
      vnc: deps.vnc,
      openUpstream: (target) =>
        new WebSocket(
          vncUpstreamWebSocketUrl(target.host, target.port),
          "binary"
        ),
      noteInput: deps.noteInput,
    }).then((handled) => {
      if (!handled && !socket.destroyed) socket.destroy()
    })
  })

  async function handleRequest(
    req: IncomingMessage,
    res: ServerResponse
  ): Promise<void> {
    const url = new URL(req.url ?? "/", "http://127.0.0.1")
    if (url.pathname === "/healthz") {
      res.writeHead(200, { "content-type": "text/plain" })
      res.end("ok")
      return
    }
    if (url.pathname !== "/api/desktop/events") {
      sendJson(res, 404, { code: "NOT_FOUND", message: "Not found." }, {})
      return
    }

    const requestOrigin = req.headers.origin
    const allowedOrigin =
      typeof requestOrigin === "string" && requestOrigin === deps.appOrigin
    if (typeof requestOrigin === "string" && !allowedOrigin) {
      sendJson(res, 403, { code: "FORBIDDEN", message: "Origin denied." }, {})
      return
    }
    const extra = allowedOrigin ? corsHeaders(requestOrigin) : {}

    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        ...extra,
        "Access-Control-Allow-Methods": "GET, OPTIONS",
        "Access-Control-Allow-Headers":
          req.headers["access-control-request-headers"] ?? "",
      })
      res.end()
      return
    }

    if (req.method !== "GET") {
      sendJson(
        res,
        405,
        { code: "METHOD_NOT_ALLOWED", message: "Use GET." },
        extra
      )
      return
    }

    const authz = await deps.authorizeEvents({
      headers: headersFromNode(req.headers),
      desktopId: queryValue(url, "desktopId"),
      organizationId: queryValue(url, "organizationId"),
    })
    if (!authz.ok) {
      sendJson(
        res,
        authz.status,
        { code: authz.code, message: authz.message },
        extra
      )
      return
    }

    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
      ...extra,
    })
    res.write(encoder.encode("retry: 3000\n\n"))

    let closed = false
    let heartbeat: ReturnType<typeof setInterval> | null = null
    const client: SseClient = {
      desktopId: authz.desktopId ?? "",
      viewerUserId: authz.viewerUserId,
      ownerUserId: authz.ownerUserId,
      seenAuditIds: new Set(),
      write: (chunk) => {
        if (closed) return
        try {
          res.write(chunk)
        } catch {
          cleanup()
        }
      },
      buffer: [],
      live: false,
    }

    const cleanup = () => {
      if (closed) return
      closed = true
      clients.delete(client)
      if (heartbeat) clearInterval(heartbeat)
      req.removeListener("close", cleanup)
    }
    req.on("close", cleanup)

    const beat = () => {
      heartbeat = setInterval(() => {
        client.write(encoder.encode(": heartbeat\n\n"))
      }, 15_000)
    }

    if (!authz.desktopId) {
      client.write(
        formatSseEvent("sync", {
          desktop: null,
          auditLogs: [],
          snapshots: [],
        })
      )
      beat()
      return
    }

    client.desktopId = authz.desktopId
    clients.add(client)
    try {
      const payload = await deps.syncPayload({
        desktopId: authz.desktopId,
        ownerUserId: authz.ownerUserId,
        organizationId: authz.organizationId,
        readOnly: authz.readOnly,
        viewerUserId: authz.viewerUserId,
      })
      if (!shouldAttachDesktopStream(closed)) return
      rememberSyncAudits(payload, client.seenAuditIds)
      client.write(formatSseEvent("sync", payload))
      client.live = true
      const pending = client.buffer.splice(0)
      for (const fact of pending) writeFact(client, fact)
      beat()
    } catch {
      cleanup()
      res.end()
    }
  }

  await new Promise<void>((resolve) => {
    server.listen(deps.port, () => resolve())
  })
  const address = server.address() as AddressInfo

  return {
    port: address.port,
    async close() {
      subscription.unsubscribe()
      await nc.drain()
      await new Promise<void>((resolve) => server.close(() => resolve()))
    },
  }
}
