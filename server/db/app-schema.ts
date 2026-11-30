import { relations } from "drizzle-orm"
import { pgTable, text, timestamp, boolean, index } from "drizzle-orm/pg-core"

import { user } from "./auth-schema"

export const desktop = pgTable(
  "desktop",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .unique()
      .references(() => user.id, { onDelete: "cascade" }),
    sandboxId: text("sandbox_id"),
    templateId: text("template_id").default("base").notNull(),
    status: text("status").default("stopped").notNull(),
    vncUrl: text("vnc_url"),
    mcpTokenHash: text("mcp_token_hash"),
    mcpTokenPrefix: text("mcp_token_prefix"),
    takeoverActive: boolean("takeover_active").default(false).notNull(),
    lastActiveAt: timestamp("last_active_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [index("desktop_userId_idx").on(table.userId)]
)

export const desktopAuditLog = pgTable(
  "desktop_audit_log",
  {
    id: text("id").primaryKey(),
    desktopId: text("desktop_id")
      .notNull()
      .references(() => desktop.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    actor: text("actor").notNull(),
    tool: text("tool").notNull(),
    summary: text("summary").notNull(),
    status: text("status").default("ok").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("desktop_audit_log_desktopId_idx").on(table.desktopId),
    index("desktop_audit_log_userId_idx").on(table.userId),
  ]
)

export const desktopRelations = relations(desktop, ({ one, many }) => ({
  user: one(user, {
    fields: [desktop.userId],
    references: [user.id],
  }),
  auditLogs: many(desktopAuditLog),
}))

export const desktopAuditLogRelations = relations(
  desktopAuditLog,
  ({ one }) => ({
    desktop: one(desktop, {
      fields: [desktopAuditLog.desktopId],
      references: [desktop.id],
    }),
    user: one(user, {
      fields: [desktopAuditLog.userId],
      references: [user.id],
    }),
  })
)
