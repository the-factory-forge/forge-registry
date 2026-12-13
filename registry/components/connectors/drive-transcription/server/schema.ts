import { sql } from "drizzle-orm";
import { check, integer, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";

import type { DriveTranscriptionFailure } from "@/components/connectors/drive-transcription/types";
import { driveEntries } from "@/components/plugins/drive/server/schema";

export const driveTranscripts = pgTable(
  "drive_transcript",
  {
    entryId: uuid("entry_id")
      .notNull()
      .references(() => driveEntries.id, { onDelete: "cascade" }),
    sourceVersion: timestamp("source_version", { withTimezone: true }).notNull(),
    state: text("state").$type<"processing" | "ready" | "failed">().notNull(),
    text: text("text"),
    revision: integer("revision").notNull().default(0),
    attemptId: uuid("attempt_id").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    error: text("error").$type<DriveTranscriptionFailure>(),
  },
  (t) => [
    primaryKey({ columns: [t.entryId, t.sourceVersion] }),
    check("drive_transcript_state", sql`${t.state} in ('processing', 'ready', 'failed')`),
    check(
      "drive_transcript_text",
      sql`${t.text} is null or char_length(${t.text}) between 1 and 64000`,
    ),
    check("drive_transcript_ready", sql`${t.state} <> 'ready' or ${t.text} is not null`),
    check("drive_transcript_revision", sql`${t.revision} >= 0`),
  ],
);
