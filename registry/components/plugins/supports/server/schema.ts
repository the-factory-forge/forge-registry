import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

import type {
  SupportAuthor,
  SupportPriority,
  SupportStatus,
  SupportType,
} from "@/components/plugins/supports/types";

export const supportsTickets = sqliteTable(
  "supports_ticket",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    description: text("description").notNull(),
    type: text("type").$type<SupportType>().notNull(),
    status: text("status").$type<SupportStatus>().notNull().default("open"),
    priority: text("priority").$type<SupportPriority>(),
    author: text("author", { mode: "json" }).$type<SupportAuthor>().notNull(),
    authorName: text("author_name").generatedAlwaysAs(sql`author->>'name'`),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(cast(unixepoch('subsec') * 1000 as integer))`),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(cast(unixepoch('subsec') * 1000 as integer))`),
  },
  (table) => [
    index("supports_ticket_updated").on(table.updatedAt, table.id),
    check("supports_ticket_priority", sql`${table.priority} in ('P0', 'P1', 'P2', 'P3', 'P4')`),
  ],
);

export const supportsActivity = sqliteTable(
  "supports_activity",
  {
    id: text("id").primaryKey(),
    ticketId: text("ticket_id")
      .notNull()
      .references(() => supportsTickets.id),
    kind: text("kind").$type<"comment" | "status">().notNull(),
    body: text("body").notNull().default(""),
    status: text("status").$type<SupportStatus>(),
    author: text("author", { mode: "json" }).$type<SupportAuthor>().notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(cast(unixepoch('subsec') * 1000 as integer))`),
  },
  (table) => [index("supports_activity_ticket").on(table.ticketId, table.createdAt, table.id)],
);

export const supportsAttachments = sqliteTable(
  "supports_attachment",
  {
    id: text("id").primaryKey(),
    actorId: text("actor_id").notNull(),
    requestId: text("request_id").notNull(),
    fingerprint: text("fingerprint").notNull(),
    name: text("name").notNull(),
    contentType: text("content_type").notNull(),
    size: integer("size").notNull(),
    key: text("key").notNull(),
    state: text("state")
      .$type<"uploading" | "ready" | "attached" | "cleanup" | "deleted">()
      .notNull(),
    ticketId: text("ticket_id").references(() => supportsTickets.id),
    activityId: text("activity_id").references(() => supportsActivity.id),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(cast(unixepoch('subsec') * 1000 as integer))`),
  },
  (table) => [
    uniqueIndex("supports_attachment_request").on(table.actorId, table.requestId),
    index("supports_attachment_ticket").on(table.ticketId),
    index("supports_attachment_cleanup").on(table.state, table.updatedAt),
  ],
);

export const supportsMutations = sqliteTable("supports_mutation", {
  key: text("key").primaryKey(),
  fingerprint: text("fingerprint").notNull(),
  ticketId: text("ticket_id")
    .notNull()
    .references(() => supportsTickets.id),
});
export type SupportTicketRecord = typeof supportsTickets.$inferSelect;
export type SupportAttachmentRecord = typeof supportsAttachments.$inferSelect;
