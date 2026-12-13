import { index, sqliteTable, text } from "drizzle-orm/sqlite-core";

import type { AgentStoredConnection } from "@/components/plugins/agents/server/connection.server";
import type { AgentRecord, AgentStoredAttachment } from "@/components/plugins/agents/server/types";

/** One website-level connection; the API key is authenticated ciphertext. */
export const agentsModelConnection = sqliteTable("agents_model_connection", {
  id: text("id").primaryKey(),
  document: text("document", { mode: "json" }).$type<AgentStoredConnection>().notNull(),
});

/** Compose with the host schema; user deletion must call the service's removeOwner first. */
export const agentsConversations = sqliteTable(
  "agents_conversation",
  {
    id: text("id").primaryKey(),
    ownerId: text("owner_id").notNull(),
    operationId: text("operation_id").notNull(),
    source: text("source").notNull().default("chat"),
    title: text("title").notNull(),
    updatedAt: text("updated_at").notNull(),
    document: text("document", { mode: "json" }).$type<AgentRecord>().notNull(),
  },
  (t) => [index("agents_conversation_owner_operation").on(t.ownerId, t.operationId, t.updatedAt)],
);

// Cleanup rows outlive deleted chats so a failed object deletion remains recoverable.
export const agentsAttachments = sqliteTable(
  "agents_attachment",
  {
    id: text("id").primaryKey(),
    ownerId: text("owner_id").notNull(),
    conversationId: text("conversation_id").notNull(),
    document: text("document", { mode: "json" }).$type<AgentStoredAttachment>().notNull(),
  },
  (t) => [index("agents_attachment_conversation").on(t.ownerId, t.conversationId)],
);
