import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import type { InterventionDraft } from "@/components/plugins/interventions/model";

export const interventions = sqliteTable(
  "forge_intervention",
  {
    id: text("id").primaryKey(),
    revision: integer("revision").notNull().default(1),
    title: text("title").notNull(),
    location: text("location").notNull().default(""),
    siteContact: text("site_contact", { mode: "json" }).$type<
      NonNullable<InterventionDraft["siteContact"]>
    >(),
    startsAt: integer("starts_at", { mode: "timestamp_ms" }).notNull(),
    endsAt: integer("ends_at", { mode: "timestamp_ms" }).notNull(),
    participants: text("participants", { mode: "json" })
      .$type<InterventionDraft["participants"]>()
      .notNull(),
    notes: text("notes").notNull().default(""),
  },
  (t) => [
    index("forge_intervention_start_idx").on(t.startsAt, t.id),
    check("forge_intervention_dates", sql`${t.endsAt} > ${t.startsAt}`),
    check("forge_intervention_revision", sql`${t.revision} > 0`),
  ],
);
