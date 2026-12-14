import type { IncomingMessage, IncomingHttpHeaders } from "node:http"
import type { Duplex } from "node:stream"
import { WebSocket, WebSocketServer, type RawData } from "ws"

import type { VncProxyDecision } from "./gate"

const websocketServer = new WebSocketServer({
  noServer: true,
  handleProtocols(protocols) {
    return protocols.has("binary") ? "binary" : false
  },
})

const VNC_INPUT_MIN_INTERVAL_MS = 60_000
const lastVncInputAt = new Map<string, number>()

export type VncInputActivity = {
  desktopId?: string
  inputControl?: boolean
  noteInput?: (desktopId: string, at: Date) => void
  now?: () => Date
}

export function recordVncClientInput(
  activity: VncInputActivity | undefined
): boolean {
  if (!activity?.inputControl || !activity.desktopId || !activity.noteInput) {
    return false
  }
  const at = activity.now?.() ?? new Date()
  const previous = lastVncInputAt.get(activity.desktopId)
  if (
    previous !== undefined &&
    at.getTime() - previous < VNC_INPUT_MIN_INTERVAL_MS
  ) {
    return false
  }
  lastVncInputAt.set(activity.desktopId, at.getTime())
  activity.noteInput(activity.desktopId, at)
  return true
}

export function resetVncInputActivityForTests(): void {
  lastVncInputAt.clear()
}

export type VncDialTarget = {
  host: string
  port: number
}

export const FAKE_VNC_FRAME = Buffer.from("kompyutah-fake-vnc")

export type VncUpgradeDeps = {
  authorize: (desktopId: string, headers: Headers) => Promise<VncProxyDecision>
  openUpstream: (target: VncDialTarget) => WebSocket
  noteInput?: (desktopId: string, at: Date) => void
  now?: () => Date
  vnc?: "dial" | "fake"
}

export function matchVncWebSocketPath(url: string | undefined): string | null {
  if (!url) return null
  const path = url.split("?")[0] ?? ""
  const match = /^\/api\/desktop\/vnc\/([A-Za-z0-9_-]+)\/websockify\/?$/.exec(
    path
  )
  return match?.[1] ?? null
}

export function vncUpstreamWebSocketUrl(host: string, port: number): string {
  if (host.length === 0) throw new Error("vnc host is empty")
  return `ws://${host}:${port}/websockify`
}

export function headersFromNode(raw: IncomingHttpHeaders): Headers {
  const headers = new Headers()
  for (const [key, value] of Object.entries(raw)) {
    if (value === undefined) continue
    if (Array.isArray(value)) {
      for (const item of value) headers.append(key, item)
    } else {
      headers.set(key, value)
    }
  }
  return headers
}

function reasonPhrase(status: number): string {
  if (status === 401) return "Unauthorized"
  if (status === 403) return "Forbidden"
  if (status === 404) return "Not Found"
  return "Conflict"
}

function rejectUpgrade(
  socket: Duplex,
  decision: Extract<VncProxyDecision, { ok: false }>
): void {
  const body = JSON.stringify({
    code: decision.code,
    message: decision.message,
  })
  socket.write(
    `HTTP/1.1 ${decision.status} ${reasonPhrase(decision.status)}\r\n` +
      "Content-Type: application/json\r\n" +
      `Content-Length: ${Buffer.byteLength(body)}\r\n` +
      "Connection: close\r\n\r\n" +
      body
  )
  socket.destroy()
}

function pipeWebSockets(
  client: WebSocket,
  upstream: WebSocket,
  activity?: VncInputActivity
): void {
  const pending: { data: RawData; binary: boolean }[] = []

  const sendUpstream = (data: RawData, binary: boolean) => {
    if (upstream.readyState === WebSocket.OPEN) {
      upstream.send(data, { binary })
      return
    }
    if (upstream.readyState === WebSocket.CONNECTING) {
      pending.push({ data, binary })
    }
  }

  const flushPending = () => {
    for (const item of pending.splice(0)) sendUpstream(item.data, item.binary)
  }

  client.on("message", (data, isBinary) => {
    sendUpstream(data, isBinary)
    recordVncClientInput(activity)
  })
  upstream.on("open", flushPending)
  if (upstream.readyState === WebSocket.OPEN) flushPending()
  upstream.on("message", (data, isBinary) => {
    if (client.readyState === WebSocket.OPEN)
      client.send(data, { binary: isBinary })
  })

  const closePeer = (peer: WebSocket) => {
    if (
      peer.readyState === WebSocket.OPEN ||
      peer.readyState === WebSocket.CONNECTING
    ) {
      peer.close()
    }
  }
  client.on("close", () => closePeer(upstream))
  upstream.on("close", () => closePeer(client))
  client.on("error", () => closePeer(upstream))
  upstream.on("error", () => closePeer(client))
}

export async function handleVncUpgrade(
  req: IncomingMessage,
  socket: Duplex,
  head: Buffer,
  deps: VncUpgradeDeps
): Promise<boolean> {
  const desktopId = matchVncWebSocketPath(req.url)
  if (!desktopId) return false

  try {
    const decision = await deps.authorize(
      desktopId,
      headersFromNode(req.headers)
    )
    if (!decision.ok) {
      rejectUpgrade(socket, decision)
      return true
    }

    if (deps.vnc === "fake") {
      await new Promise<void>((resolve, reject) => {
        websocketServer.handleUpgrade(req, socket, head, (client) => {
          try {
            client.send(FAKE_VNC_FRAME, { binary: true })
            client.close()
            resolve()
          } catch (error) {
            reject(error)
          }
        })
      })
      return true
    }

    await new Promise<void>((resolve, reject) => {
      websocketServer.handleUpgrade(req, socket, head, (client) => {
        try {
          pipeWebSockets(
            client,
            deps.openUpstream({
              host: decision.vncHost,
              port: decision.upstreamPort,
            }),
            {
              desktopId: decision.desktopId,
              inputControl: decision.inputControl,
              noteInput: deps.noteInput,
              now: deps.now,
            }
          )
          resolve()
        } catch (error) {
          reject(error)
        }
      })
    })
    return true
  } catch {
    if (!socket.destroyed) socket.destroy()
    return true
  }
}
