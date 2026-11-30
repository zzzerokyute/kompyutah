import "server-only"

import { EventEmitter } from "node:events"

import type {
  AuditLogDto,
  DesktopRecordDto,
  SnapshotDto,
} from "@/server/routes/desktop/model"

export type DesktopStreamEvent =
  | { type: "audit"; desktopId: string; entry: AuditLogDto }
  | { type: "desktop"; desktopId: string; desktop: DesktopRecordDto }
  | { type: "snapshots"; desktopId: string; snapshots: SnapshotDto[] }

const globalForEvents = globalThis as typeof globalThis & {
  __kompyutahDesktopEvents?: EventEmitter
}

function getBus(): EventEmitter {
  if (!globalForEvents.__kompyutahDesktopEvents) {
    const emitter = new EventEmitter()
    emitter.setMaxListeners(200)
    globalForEvents.__kompyutahDesktopEvents = emitter
  }
  return globalForEvents.__kompyutahDesktopEvents
}

function channelName(desktopId: string): string {
  return `desktop:${desktopId}`
}

export function emitDesktopEvent(event: DesktopStreamEvent): void {
  getBus().emit(channelName(event.desktopId), event)
}

export function subscribeDesktopEvents(
  desktopId: string,
  listener: (event: DesktopStreamEvent) => void
): () => void {
  const bus = getBus()
  const channel = channelName(desktopId)
  bus.on(channel, listener)
  return () => {
    bus.off(channel, listener)
  }
}
