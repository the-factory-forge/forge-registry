import { sql } from "drizzle-orm";
import { check, index, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

import type { InterventionDraft } from "@/components/plugins/interventions/model";

export const interventions = pgTable(
  "forge_intervention",
  {
    id: uuid("id").primaryKey(),
    revision: integer("revision").notNull().default(1),
    title: text("title").notNull(),
    location: text("location").notNull().default(""),
    startsAt: timestamp("starts_at", { withTimezone: true, mode: "string" }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true, mode: "string" }).notNull(),
    participants: jsonb("participants").$type<InterventionDraft["participants"]>().notNull(),
    notes: text("notes").notNull().default(""),
  },
  (t) => [
    index("forge_intervention_start_idx").on(t.startsAt, t.id),
    check("forge_intervention_dates", sql`${t.endsAt} > ${t.startsAt}`),
    check("forge_intervention_revision", sql`${t.revision} > 0`),
  ],
);
