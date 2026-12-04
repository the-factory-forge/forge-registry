import { sql } from "drizzle-orm";
import {
  pgTable,
  uuid,
  text,
  bigint,
  timestamp,
  unique,
  foreignKey,
  check,
  index,
  uniqueIndex,
  jsonb,
} from "drizzle-orm/pg-core";
export const driveSpaces = pgTable(
  "drive_space",
  {
    id: uuid("id").primaryKey(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
  },
  (t) => [unique("drive_space_entity").on(t.entityType, t.entityId)],
);
export const driveEntries = pgTable(
  "drive_entry",
  {
    id: uuid("id").primaryKey(),
    spaceId: uuid("space_id")
      .notNull()
      .references(() => driveSpaces.id),
    parentId: uuid("parent_id"),
    kind: text("kind").$type<"file" | "folder">().notNull(),
    name: text("name").notNull(),
    size: bigint("size", { mode: "number" }).notNull().default(0),
    contentType: text("content_type").notNull().default("application/octet-stream"),
    storageId: uuid("storage_id"),
    storageName: text("storage_name"),
    state: text("state")
      .$type<"uploading" | "ready" | "deleting" | "trashed" | "purging">()
      .notNull(),
    uploadedAt: timestamp("uploaded_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    trashRootId: uuid("trash_root_id"),
    originalParentId: uuid("original_parent_id"),
    originalPath: text("original_path"),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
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

export const driveUploads = pgTable(
  "drive_upload",
  {
    id: uuid("id").primaryKey(),
    spaceId: uuid("space_id")
      .notNull()
      .references(() => driveSpaces.id),
    entryId: uuid("entry_id").notNull(),
    storageId: uuid("storage_id").notNull(),
    storageName: text("storage_name"),
    input: jsonb("input")
      .$type<{
        parentId: string | null;
        name: string;
        size: number;
        contentType: string;
        relativePath?: string;
      }>()
      .notNull(),
    state: text("state").$type<"active" | "completed" | "cancelled">().notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "string" }).notNull(),
  },
  (t) => [
    check("drive_upload_state", sql`${t.state} in ('active', 'completed', 'cancelled')`),
    index("drive_upload_cleanup").on(t.state, t.expiresAt),
  ],
);

export type DriveSpaceRecord = typeof driveSpaces.$inferSelect;
export type DriveEntryRecord = typeof driveEntries.$inferSelect;
export type DriveUploadRecord = typeof driveUploads.$inferSelect;
