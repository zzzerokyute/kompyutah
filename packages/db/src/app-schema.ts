import { relations, sql } from "drizzle-orm"
import {
  pgTable,
  text,
  timestamp,
  boolean,
  integer,
  index,
  uniqueIndex,
  jsonb,
} from "drizzle-orm/pg-core"

import { user } from "./auth-schema"

export const mailCapture = pgTable(
  "mail_capture",
  {
    id: text("id").primaryKey(),
    recipient: text("recipient").notNull(),
    subject: text("subject").notNull(),
    body: text("body").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("mail_capture_recipient_idx").on(table.recipient)]
)

export const host = pgTable("host", {
  id: text("id").primaryKey(),
  agentUrl: text("agent_url").notNull(),
  vncHost: text("vnc_host").notNull(),
  maxRunning: integer("max_running").notNull(),
  lastSeenAt: timestamp("last_seen_at").defaultNow().notNull(),
})

export const desktop = pgTable(
  "desktop",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .unique()
      .references(() => user.id, { onDelete: "cascade" }),
    hostId: text("host_id").references(() => host.id),
    sandboxId: text("sandbox_id"),
    templateId: text("template_id").default("base").notNull(),
    imageVersion: text("image_version").default("1").notNull(),
    status: text("status").default("stopped").notNull(),
    vncUrl: text("vnc_url"),
    vncPort: integer("vnc_port"),
    takeoverActive: boolean("takeover_active").default(false).notNull(),
    takeoverByUserId: text("takeover_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    sharedWithOrg: boolean("shared_with_org").default(true).notNull(),
    lastActiveAt: timestamp("last_active_at"),
    // When the plan's session limit (sandboxTimeoutSeconds) runs out for the
    // guest's current boot. The scheduler pauses a running desktop past it.
    sessionEndsAt: timestamp("session_ends_at", { withTimezone: true }),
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

export const humanHelpRequest = pgTable(
  "human_help_request",
  {
    id: text("id").primaryKey(),
    desktopId: text("desktop_id")
      .notNull()
      .references(() => desktop.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    reason: text("reason"),
    approval: jsonb("approval"),
    pageUrl: text("page_url").notNull(),
    tabKey: text("tab_key").notNull(),
    status: text("status").default("pending").notNull(),
    resolutionNote: text("resolution_note"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("human_help_request_desktopId_status_idx").on(
      table.desktopId,
      table.status
    ),
  ]
)

export const desktopSnapshot = pgTable(
  "desktop_snapshot",
  {
    id: text("id").primaryKey(),
    desktopId: text("desktop_id")
      .notNull()
      .references(() => desktop.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    e2bSnapshotId: text("e2b_snapshot_id").notNull(),
    sourceSandboxId: text("source_sandbox_id"),
    mode: text("mode").default("full").notNull(),
    status: text("status").default("ready").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("desktop_snapshot_desktopId_idx").on(table.desktopId),
    index("desktop_snapshot_userId_idx").on(table.userId),
  ]
)

export const hostRelations = relations(host, ({ many }) => ({
  desktops: many(desktop),
}))

export const desktopRelations = relations(desktop, ({ one, many }) => ({
  user: one(user, {
    fields: [desktop.userId],
    references: [user.id],
  }),
  host: one(host, {
    fields: [desktop.hostId],
    references: [host.id],
  }),
  takeoverByUser: one(user, {
    fields: [desktop.takeoverByUserId],
    references: [user.id],
    relationName: "desktop_takeover_user",
  }),
  auditLogs: many(desktopAuditLog),
  snapshots: many(desktopSnapshot),
  helpRequests: many(humanHelpRequest),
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

export const humanHelpRequestRelations = relations(
  humanHelpRequest,
  ({ one }) => ({
    desktop: one(desktop, {
      fields: [humanHelpRequest.desktopId],
      references: [desktop.id],
    }),
    user: one(user, {
      fields: [humanHelpRequest.userId],
      references: [user.id],
    }),
  })
)

export const desktopSnapshotRelations = relations(
  desktopSnapshot,
  ({ one }) => ({
    desktop: one(desktop, {
      fields: [desktopSnapshot.desktopId],
      references: [desktop.id],
    }),
    user: one(user, {
      fields: [desktopSnapshot.userId],
      references: [user.id],
    }),
  })
)

export const vaultItem = pgTable(
  "vault_item",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    label: text("label").notNull(),
    hints: text("hints"),
    accessPolicy: text("access_policy").default("auto").notNull(),
    envName: text("env_name"),
    metaJson: jsonb("meta_json").notNull(),
    secretCiphertext: text("secret_ciphertext").notNull(),
    secretIv: text("secret_iv").notNull(),
    secretTag: text("secret_tag").notNull(),
    wrappedDek: text("wrapped_dek").notNull(),
    kekId: text("kek_id").notNull(),
    lastUsedAt: timestamp("last_used_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("vault_item_userId_idx").on(table.userId),
    index("vault_item_userId_kind_idx").on(table.userId, table.kind),
    uniqueIndex("vault_item_user_env_name_uidx")
      .on(table.userId, table.envName)
      .where(sql`kind = 'env_secret' AND env_name IS NOT NULL`),
  ]
)

export const vaultSpendLog = pgTable(
  "vault_spend_log",
  {
    id: text("id").primaryKey(),
    itemId: text("item_id")
      .notNull()
      .references(() => vaultItem.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    chainId: integer("chain_id").notNull(),
    toAddress: text("to_address").notNull(),
    valueWei: text("value_wei").notNull(),
    txHash: text("tx_hash"),
    status: text("status").default("reserved").notNull(),
    idempotencyKey: text("idempotency_key"),
    requestHash: text("request_hash"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("vault_spend_log_item_created_idx").on(table.itemId, table.createdAt),
    uniqueIndex("vault_spend_log_item_key_uidx").on(
      table.itemId,
      table.idempotencyKey
    ),
  ]
)

export const vaultItemRelations = relations(vaultItem, ({ one, many }) => ({
  user: one(user, {
    fields: [vaultItem.userId],
    references: [user.id],
  }),
  spendLogs: many(vaultSpendLog),
}))

export const vaultSpendLogRelations = relations(vaultSpendLog, ({ one }) => ({
  item: one(vaultItem, {
    fields: [vaultSpendLog.itemId],
    references: [vaultItem.id],
  }),
  user: one(user, {
    fields: [vaultSpendLog.userId],
    references: [user.id],
  }),
}))
