import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  sqliteTable,
  primaryKey,
  text,
  uniqueIndex,
  type AnySQLiteColumn,
} from "drizzle-orm/sqlite-core";

import { sharedCategories as timeCategories } from "@/components/utils/category-schema";

export function createTimeTrackingSchema(
  user: { id: AnySQLiteColumn<{ data: string }> },
  project: { id: AnySQLiteColumn<{ data: string }> },
) {
  const timeEntries = sqliteTable(
    "time_entry",
    {
      id: text().primaryKey(),
      employeeId: text("employee_id")
        .notNull()
        .references(() => user.id, { onDelete: "restrict" }),
      projectId: text("project_id").references(() => project.id, { onDelete: "restrict" }),
      taskName: text("task_name").notNull().default(""),
      billable: integer({ mode: "boolean" }).notNull().default(false),
      start: integer("started_at_ms").notNull(),
      end: integer("ended_at_ms"),
    },
    (t) => [
      index("time_entry_employee_start").on(t.employeeId, t.start),
      uniqueIndex("time_entry_one_running")
        .on(t.employeeId)
        .where(sql`${t.end} is null`),
      check("time_entry_duration", sql`${t.end} is null or ${t.end} > ${t.start}`),
    ],
  );
  const timeEntryCategories = sqliteTable(
    "time_entry_category",
    {
      entryId: text("entry_id")
        .notNull()
        .references(() => timeEntries.id, { onDelete: "cascade" }),
      categoryId: text("category_id")
        .notNull()
        .references(() => timeCategories.id, { onDelete: "restrict" }),
    },
    (t) => [
      primaryKey({ columns: [t.entryId, t.categoryId] }),
      index("time_entry_category_id").on(t.categoryId),
    ],
  );
  const weeklyTargets = sqliteTable(
    "time_weekly_target",
    {
      employeeId: text("employee_id")
        .notNull()
        .references(() => user.id, { onDelete: "restrict" }),
      week: text().notNull(),
      singleWeek: integer("single_week", { mode: "boolean" }).notNull(),
      minutes: integer().notNull(),
    },
    (t) => [
      primaryKey({ columns: [t.employeeId, t.week, t.singleWeek] }),
      check("time_target_minutes", sql`${t.minutes} between 0 and 10080`),
    ],
  );
  return { timeEntries, timeEntryCategories, weeklyTargets, timeCategories };
}
