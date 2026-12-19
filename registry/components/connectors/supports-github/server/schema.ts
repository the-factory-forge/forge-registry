import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

import type { SupportsGithubFailure } from "@/components/connectors/supports-github/contracts";
import { supportsTickets } from "@/components/plugins/supports/server/schema";
import type {
  SupportAuthor,
  SupportPriority,
  SupportStatus,
  SupportType,
} from "@/components/plugins/supports/types";

export interface GithubJobPayload {
  title?: string;
  body?: string;
  attachments?: { id: string; name: string }[];
  type?: SupportType;
  status?: SupportStatus;
  priority?: SupportPriority | null;
  baseRevision?: string;
  author?: SupportAuthor;
  sourceAt?: string;
  remoteId?: number;
  sourceUrl?: string;
  tooLong?: boolean;
}
export const supportsGithubBindings = sqliteTable(
  "supports_github_binding",
  {
    ticketId: text("ticket_id")
      .primaryKey()
      .references(() => supportsTickets.id),
    repositoryId: integer("repository_id").notNull(),
    installationId: integer("installation_id").notNull(),
    issueId: integer("issue_id"),
    issueNumber: integer("issue_number"),
    issueUrl: text("issue_url"),
    remoteRevision: text("remote_revision").notNull().default(""),
    externalRevision: text("external_revision").notNull().default(""),
    commentPage: integer("comment_page").notNull().default(1),
    failure: text("failure").$type<SupportsGithubFailure>(),
    lease: text("lease"),
    leaseUntil: integer("lease_until", { mode: "timestamp_ms" }),
    reconciledAt: integer("reconciled_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(cast(unixepoch('subsec') * 1000 as integer))`),
  },
  (table) => [uniqueIndex("supports_github_issue").on(table.repositoryId, table.issueId)],
);

export const supportsGithubJobs = sqliteTable(
  "supports_github_job",
  {
    id: text("id").primaryKey(),
    ticketId: text("ticket_id")
      .notNull()
      .references(() => supportsGithubBindings.ticketId),
    sourceKey: text("source_key").notNull().unique(),
    direction: text("direction").$type<"inbound" | "outbound">().notNull(),
    kind: text("kind")
      .$type<"create" | "comment" | "status" | "type" | "priority" | "missing">()
      .notNull(),
    state: text("state")
      .$type<"pending" | "sending" | "failed" | "blocked" | "done" | "redacted">()
      .notNull()
      .default("pending"),
    payload: text("payload", { mode: "json" }).$type<GithubJobPayload>().notNull(),
    failure: text("failure").$type<SupportsGithubFailure>(),
    attempts: integer("attempts").notNull().default(0),
    availableAt: integer("available_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(cast(unixepoch('subsec') * 1000 as integer))`),
    attemptedAt: integer("attempted_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(cast(unixepoch('subsec') * 1000 as integer))`),
  },
  (table) => [index("supports_github_queue").on(table.ticketId, table.createdAt, table.id)],
);

// Keep source keys after redaction so webhook redelivery and reconciliation cannot resurrect content.
export const supportsGithubMessages = sqliteTable("supports_github_message", {
  sourceKey: text("source_key").primaryKey(),
  ticketId: text("ticket_id")
    .notNull()
    .references(() => supportsGithubBindings.ticketId),
  jobId: text("job_id").references(() => supportsGithubJobs.id),
  remoteId: integer("remote_id"),
  activityId: text("activity_id"),
  redacted: integer("redacted").notNull().default(0),
});
export const supportsGithubDeliveries = sqliteTable("supports_github_delivery", {
  id: text("id").primaryKey(),
  fingerprint: text("fingerprint").notNull(),
});
export type GithubBinding = typeof supportsGithubBindings.$inferSelect;
export type GithubJob = typeof supportsGithubJobs.$inferSelect;
