import { connect, StringCodec, type NatsConnection } from "nats"

import { factDesktopSubject } from "@kompyutah/contracts"

import type { PublicHelpNotice } from "./human-help"
import type {
  AuditLogDto,
  DesktopRecordDto,
  SnapshotDto,
} from "../routes/desktop/model"

export type DesktopStreamEvent =
  | { type: "audit"; desktopId: string; entry: AuditLogDto }
  | { type: "desktop"; desktopId: string; desktop: DesktopRecordDto }
  | { type: "snapshots"; desktopId: string; snapshots: SnapshotDto[] }
  | { type: "help"; desktopId: string; pending: PublicHelpNotice[] }

export type DesktopFact =
  | { type: "audit"; desktopId: string; entry: Record<string, unknown> }
  | { type: "desktop"; desktopId: string; desktop: Record<string, unknown> }
  | { type: "snapshots"; desktopId: string; snapshots: unknown }
  | { type: "help"; desktopId: string; pending: unknown }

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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

export function parseDesktopFact(value: unknown): DesktopFact | null {
  if (!isRecord(value)) return null
  const desktopId = value.desktopId
  if (typeof desktopId !== "string" || desktopId.length === 0) return null
  if (value.type === "audit" && isRecord(value.entry)) {
    return { type: "audit", desktopId, entry: value.entry }
  }
  if (value.type === "desktop" && isRecord(value.desktop)) {
    return { type: "desktop", desktopId, desktop: value.desktop }
  }
  if (value.type === "snapshots") {
    return { type: "snapshots", desktopId, snapshots: value.snapshots }
  }
  if (value.type === "help") {
    return { type: "help", desktopId, pending: value.pending }
  }
  return null
}

export async function publishDesktopFact(
  event: DesktopStreamEvent
): Promise<void> {
  try {
    const nc = await sharedConnection()
    nc.publish(
      factDesktopSubject(event.desktopId),
      sc.encode(JSON.stringify(event))
    )
    await nc.flush()
  } catch (error) {
    const detail = error instanceof Error ? error.message : "publish failed"
    console.log(
      JSON.stringify({
        publish: "failed",
        desktopId: event.desktopId,
        detail,
      })
    )
  }
}

export async function closeDesktopFactPublisher(): Promise<void> {
  const pending = connection
  connection = undefined
  if (!pending) return
  const nc = await pending
  await nc.close()
}
