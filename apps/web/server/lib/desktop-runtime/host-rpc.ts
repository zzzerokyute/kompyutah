import { connect, StringCodec, type NatsConnection } from "nats"

import type { HostGuestReply, HostGuestRequest } from "@kompyutah/domain"
import {
  natsConnectOptions,
  parseHostGuestReply,
  rpcHostSubject,
} from "@kompyutah/contracts"

import { DesktopRuntimeError } from "@kompyutah/guest"

import {
  noteDesktopHostAvailable,
  noteDesktopHostUnavailable,
} from "@/server/lib/observe"

import { hostRequestError, hostRpcTimeoutMs } from "./host-rpc-outcome"

function isRuntimeErrorReply(
  value: unknown
): value is { code: string; message: string; status: number } {
  if (!value || typeof value !== "object") return false
  const record = value as Record<string, unknown>
  return (
    typeof record.code === "string" &&
    record.code.startsWith("MSB_") &&
    typeof record.message === "string" &&
    typeof record.status === "number" &&
    !("phase" in record)
  )
}

const LOCAL_HOST_ID = "local"
const sc = StringCodec()

let connection: Promise<NatsConnection> | undefined

function sharedConnection(): Promise<NatsConnection> {
  if (!connection) {
    connection = connect(natsConnectOptions()).catch((error: unknown) => {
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
    const message = await nc
      .request(
        rpcHostSubject(LOCAL_HOST_ID),
        sc.encode(JSON.stringify(request)),
        { timeout: hostRpcTimeoutMs(request.action) }
      )
      .catch((error: unknown) => {
        const mapped = hostRequestError(error)
        if (mapped.message === "The desktop host is not available.") {
          noteDesktopHostUnavailable()
        }
        throw mapped
      })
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
    if (isRuntimeErrorReply(payload)) {
      throw new DesktopRuntimeError(
        payload.message,
        payload.status,
        payload.code
      )
    }
    const reply = parseHostGuestReply(payload)
    noteDesktopHostAvailable()
    return reply
  } catch (error) {
    if (
      error instanceof DesktopRuntimeError &&
      error.message !== "The desktop host is not available." &&
      error.message !== "The desktop host did not answer in time."
    ) {
      noteDesktopHostAvailable()
    }
    if (error instanceof DesktopRuntimeError) throw error
    const detail =
      error instanceof Error ? error.message : "Host agent did not reply"
    throw new DesktopRuntimeError(detail, 502, "DESKTOP_RUNTIME_ERROR")
  }
}
