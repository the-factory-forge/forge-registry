import { sql } from "drizzle-orm";
// Local SQLite fixture mirroring the host’s Better Auth schema.
import { index, sqliteTable, text, integer } from "drizzle-orm/sqlite-core";

import { user } from "./auth.schema.fixture.ts";

export const agentKey = sqliteTable(
  "agent_key",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    encryptedToken: text("encrypted_token").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsec') * 1000 as integer))`)
      .notNull(),
    lastUsedAt: integer("last_used_at", { mode: "timestamp_ms" }),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [index("agent_key_user_id_idx").on(table.userId)],
);
