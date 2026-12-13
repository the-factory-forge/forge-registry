import { sql } from "drizzle-orm";
import { check, integer, sqliteTable, primaryKey, text } from "drizzle-orm/sqlite-core";

import type { DriveTranscriptionFailure } from "@/components/connectors/drive-transcription/types";
import { driveEntries } from "@/components/plugins/drive/server/schema";

export const driveTranscripts = sqliteTable(
  "drive_transcript",
  {
    entryId: text("entry_id")
      .notNull()
      .references(() => driveEntries.id, { onDelete: "cascade" }),
    sourceVersion: integer("source_version", { mode: "timestamp_ms" }).notNull(),
    state: text("state").$type<"processing" | "ready" | "failed">().notNull(),
    text: text("text"),
    revision: integer("revision").notNull().default(0),
    attemptId: text("attempt_id").notNull(),
    startedAt: integer("started_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(cast(unixepoch('subsec') * 1000 as integer))`),
    error: text("error").$type<DriveTranscriptionFailure>(),
  },
  (t) => [
    primaryKey({ columns: [t.entryId, t.sourceVersion] }),
    check("drive_transcript_state", sql`${t.state} in ('processing', 'ready', 'failed')`),
    check("drive_transcript_text", sql`${t.text} is null or length(${t.text}) between 1 and 64000`),
    check("drive_transcript_ready", sql`${t.state} <> 'ready' or ${t.text} is not null`),
    check("drive_transcript_revision", sql`${t.revision} >= 0`),
  ],
);
