import { sql } from "drizzle-orm";
import {
  sqliteTable,
  text,
  unique,
  foreignKey,
  check,
  index,
  uniqueIndex,
  integer,
} from "drizzle-orm/sqlite-core";
export const driveSpaces = sqliteTable(
  "drive_space",
  {
    id: text("id").primaryKey(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
  },
  (t) => [unique("drive_space_entity").on(t.entityType, t.entityId)],
);
export const driveEntries = sqliteTable(
  "drive_entry",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id")
      .notNull()
      .references(() => driveSpaces.id),
    parentId: text("parent_id"),
    kind: text("kind").$type<"file" | "folder">().notNull(),
    name: text("name").notNull(),
    size: integer("size").notNull().default(0),
    contentType: text("content_type").notNull().default("application/octet-stream"),
    storageId: text("storage_id"),
    storageName: text("storage_name"),
    state: text("state")
      .$type<"uploading" | "ready" | "deleting" | "trashed" | "purging">()
      .notNull(),
    uploadedAt: integer("uploaded_at", { mode: "timestamp_ms" }),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(cast(unixepoch('subsec') * 1000 as integer))`),
    trashRootId: text("trash_root_id"),
    originalParentId: text("original_parent_id"),
    originalPath: text("original_path"),
    deletedAt: integer("deleted_at", { mode: "timestamp_ms" }),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }),
  },
  (t) => [
    unique("drive_entry_space_id").on(t.spaceId, t.id),
    uniqueIndex("drive_entry_name")
      .on(t.spaceId, t.parentId, t.name)
      .where(sql`${t.trashRootId} is null and ${t.parentId} is not null`),
    uniqueIndex("drive_entry_root_name")
      .on(t.spaceId, t.name)
      .where(sql`${t.trashRootId} is null and ${t.parentId} is null`),
    foreignKey({
      name: "drive_entry_parent",
      columns: [t.spaceId, t.parentId],
      foreignColumns: [t.spaceId, t.id],
    }),
    check("drive_entry_kind", sql`${t.kind} in ('file', 'folder')`),
    check(
      "drive_entry_state",
      sql`${t.state} in ('uploading', 'ready', 'deleting', 'trashed', 'purging')`,
    ),
    check("drive_entry_size", sql`${t.size} >= 0`),
    index("drive_entry_cleanup").on(t.state),
    index("drive_entry_trash_expiry")
      .on(t.expiresAt)
      .where(sql`${t.state} = 'trashed'`),
  ],
);

export const driveUploads = sqliteTable(
  "drive_upload",
  {
    id: text("id").primaryKey(),
    spaceId: text("space_id")
      .notNull()
      .references(() => driveSpaces.id),
    entryId: text("entry_id").notNull(),
    storageId: text("storage_id").notNull(),
    storageName: text("storage_name"),
    input: text("input", { mode: "json" })
      .$type<{
        parentId: string | null;
        name: string;
        size: number;
        contentType: string;
        relativePath?: string;
        /** Unsettled COPY calls sharing this key. Zero means a failed compensating DELETE. */
        pendingCopies?: { count: number; until: number };
      }>()
      .notNull(),
    state: text("state").$type<"active" | "completed" | "cancelled">().notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [
    check("drive_upload_state", sql`${t.state} in ('active', 'completed', 'cancelled')`),
    index("drive_upload_cleanup").on(t.state, t.expiresAt),
  ],
);

// No space foreign key. A remote COPY can finish after the entire space is gone.
export const driveCopyWatches = sqliteTable(
  "drive_copy_watch",
  {
    storageId: text("storage_id").primaryKey(),
    spaceId: text("space_id").notNull(),
    storageName: text("storage_name"),

    nextCheck: integer("next_check", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [index("drive_copy_watch_due").on(t.nextCheck, t.storageId)],
);

export type DriveSpaceRecord = typeof driveSpaces.$inferSelect;
export type DriveEntryRecord = typeof driveEntries.$inferSelect;
export type DriveUploadRecord = typeof driveUploads.$inferSelect;
