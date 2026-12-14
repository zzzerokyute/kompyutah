import { connect, StringCodec, type NatsConnection } from "nats"

import type { HostGuestReply, HostGuestRequest } from "@kompyutah/domain"
import { parseHostGuestReply, rpcHostSubject } from "@kompyutah/contracts"

import { DesktopRuntimeError } from "./types"

const LOCAL_HOST_ID = "local"
const sc = StringCodec()

let connection: Promise<NatsConnection> | undefined

function natsUrl(): string {
  const raw = process.env.NATS_URL?.trim()
  return raw && raw.length > 0 ? raw : "nats://127.0.0.1:4222"
}

function sharedConnection(): Promise<NatsConnection> {
  if (!connection) {
    connection = connect({ servers: natsUrl() }).catch((error: unknown) => {
      connection = undefined
      throw error
    })
  }
  return connection
}

export async function askHost(
  request: HostGuestRequest
): Promise<HostGuestReply> {
  try {
    const nc = await sharedConnection()
    const message = await nc.request(
      rpcHostSubject(LOCAL_HOST_ID),
      sc.encode(JSON.stringify(request)),
      { timeout: 120_000 }
    )
    const text = sc.decode(message.data)
    let payload: unknown
    try {
      payload = JSON.parse(text)
    } catch {
      throw new DesktopRuntimeError(
        text || "Host agent did not reply",
        502,
        "DESKTOP_RUNTIME_ERROR"
      )
    }
    return parseHostGuestReply(payload)
  } catch (error) {
    if (error instanceof DesktopRuntimeError) throw error
    const detail =
      error instanceof Error ? error.message : "Host agent did not reply"
    throw new DesktopRuntimeError(detail, 502, "DESKTOP_RUNTIME_ERROR")
  }
}
