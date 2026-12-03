import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  uuid,
  pgTable,
  primaryKey,
  text,
  uniqueIndex,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

export function createTimeTrackingSchema(
  user: { id: AnyPgColumn<{ data: string }> },
  project: { id: AnyPgColumn<{ data: string }> },
) {
  const timeCategories = pgTable("time_category", {
    id: uuid().primaryKey().defaultRandom(),
    parentId: uuid("parent_id").references((): AnyPgColumn => timeCategories.id, {
      onDelete: "restrict",
    }),
    name: text().notNull(),
    translations: jsonb().$type<Record<string, string>>().notNull().default({}),
    version: integer().notNull().default(1),
  });
  const timeEntries = pgTable(
    "time_entry",
    {
      id: text().primaryKey(),
      employeeId: text("employee_id")
        .notNull()
        .references(() => user.id, { onDelete: "restrict" }),
      projectId: text("project_id")
        .notNull()
        .references(() => project.id, { onDelete: "restrict" }),
      categoryId: uuid("category_id").references(() => timeCategories.id, { onDelete: "restrict" }),
      taskName: text("task_name").notNull().default(""),
      billable: boolean().notNull().default(false),
      start: bigint("started_at_ms", { mode: "number" }).notNull(),
      end: bigint("ended_at_ms", { mode: "number" }),
    },
    (t) => [
      index("time_entry_category").on(t.categoryId),
      index("time_entry_employee_start").on(t.employeeId, t.start),
      uniqueIndex("time_entry_one_running")
        .on(t.employeeId)
        .where(sql`${t.end} is null`),
      check("time_entry_duration", sql`${t.end} is null or ${t.end} > ${t.start}`),
    ],
  );
  const weeklyTargets = pgTable(
    "time_weekly_target",
    {
      employeeId: text("employee_id")
        .notNull()
        .references(() => user.id, { onDelete: "restrict" }),
      week: date().notNull(),
      singleWeek: boolean("single_week").notNull(),
      minutes: integer().notNull(),
    },
    (t) => [
      primaryKey({ columns: [t.employeeId, t.week, t.singleWeek] }),
      check("time_target_minutes", sql`${t.minutes} between 0 and 10080`),
    ],
  );
  return { timeEntries, weeklyTargets, timeCategories };
}
