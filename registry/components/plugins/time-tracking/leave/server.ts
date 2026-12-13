import { randomUUID } from "node:crypto";

import { and, asc, eq, gte, lte, sql } from "drizzle-orm";
import {
  sqliteTable,
  text,
  integer,
  primaryKey,
  check,
  index,
  type AnySQLiteColumn,
} from "drizzle-orm/sqlite-core";
import { z } from "zod";

import {
  vacationInput,
  type VacationInput,
  type VacationRequest,
  type LeaveYear,
} from "@/components/plugins/time-tracking/leave/model";
import { type PluginDatabase } from "@/components/utils/database";

export function createLeaveSchema(user: { id: AnySQLiteColumn<{ data: string }> }) {
  const vacationRequests = sqliteTable(
    "employee_vacation_request",
    {
      id: text().primaryKey(),
      employeeId: text("employee_id")
        .notNull()
        .references(() => user.id, { onDelete: "restrict" }),
      from: text("from_date").notNull(),
      through: text("through_date").notNull(),
      hundredths: integer("days_hundredths").notNull(),
      status: text().$type<VacationRequest["status"]>().notNull().default("pending"),
      reviewer: text().references(() => user.id, { onDelete: "set null" }),
    },
    (t) => [
      index("vacation_employee_date").on(t.employeeId, t.from),
      check("vacation_valid_dates", sql`${t.through} >= ${t.from} and ${t.hundredths} > 0`),
    ],
  );
  const vacationAllowances = sqliteTable(
    "employee_vacation_allowance",
    {
      employeeId: text("employee_id")
        .notNull()
        .references(() => user.id, { onDelete: "restrict" }),
      year: integer().notNull(),
      hundredths: integer("days_hundredths").notNull(),
    },
    (t) => [primaryKey({ columns: [t.employeeId, t.year] })],
  );
  const publicHolidays = sqliteTable("employee_public_holiday", {
    date: text().primaryKey(),
    name: text().notNull(),
  });
  return { vacationRequests, vacationAllowances, publicHolidays };
}
export function createLeaveService<C>(options: {
  db: PluginDatabase;
  schema: ReturnType<typeof createLeaveSchema>;
  staff(context: C): Promise<{ id: string; admin: boolean; canApprove: boolean } | null>;
  isEmployee(id: string): Promise<boolean>;
}) {
  const {
    db,
    schema: { vacationRequests: r, vacationAllowances: a, publicHolidays: h },
  } = options;
  async function actor(c: C) {
    const user = await options.staff(c);
    if (!user) throw new Error("FORBIDDEN");
    return user;
  }
  const yearSchema = z.number().int().min(1000).max(9999);
  const view = (row: typeof r.$inferSelect): VacationRequest => ({
    id: row.id,
    employeeId: row.employeeId,
    from: row.from,
    through: row.through,
    status: row.status,
    days: row.hundredths / 100,
  });
  return {
    async year(c: C, year: number, employeeId?: string): Promise<LeaveYear> {
      yearSchema.parse(year);
      const person = await actor(c),
        id = employeeId ?? person.id;
      if (id !== person.id && (!person.admin || !(await options.isEmployee(id))))
        throw new Error("FORBIDDEN");
      const start = year + "-01-01",
        end = year + "-12-31";
      const [requests, holidays, [allowance]] = await Promise.all([
        db
          .select()
          .from(r)
          .where(and(eq(r.employeeId, id), gte(r.from, start), lte(r.from, end)))
          .orderBy(asc(r.from)),
        db
          .select()
          .from(h)
          .where(and(gte(h.date, start), lte(h.date, end)))
          .orderBy(asc(h.date)),
        db
          .select()
          .from(a)
          .where(and(eq(a.employeeId, id), eq(a.year, year))),
      ]);
      return {
        requests: requests.map(view),
        holidays,
        allowance: allowance ? allowance.hundredths / 100 : null,
      };
    },
    async request(c: C, input: VacationInput) {
      const person = await actor(c);
      const { days, from, through } = vacationInput.parse(input);
      await db.insert(r).values({
        id: randomUUID(),
        employeeId: person.id,
        from,
        through,
        hundredths: Math.round(days * 100),
      });
    },
    async pending(c: C) {
      const person = await actor(c);
      if (!person.canApprove) throw new Error("FORBIDDEN");
      return (
        await db.select().from(r).where(eq(r.status, "pending")).orderBy(asc(r.from), asc(r.id))
      ).map(view);
    },
    async review(c: C, id: string, status: "approved" | "declined") {
      const person = await actor(c);
      if (!person.canApprove) throw new Error("FORBIDDEN");
      z.enum(["approved", "declined"]).parse(status);
      const changed = await db
        .update(r)
        .set({ status, reviewer: person.id })
        .where(and(eq(r.id, id), eq(r.status, "pending")))
        .returning({ id: r.id });
      if (!changed.length) throw new Error("STALE_REQUEST");
    },
    async allowance(c: C, employeeId: string, year: number, days: number) {
      if (!(await actor(c)).admin || !(await options.isEmployee(employeeId)))
        throw new Error("FORBIDDEN");
      yearSchema.parse(year);
      z.number().min(0).max(366).multipleOf(0.01).parse(days);
      const hundredths = Math.round(days * 100);
      await db
        .insert(a)
        .values({ employeeId, year, hundredths })
        .onConflictDoUpdate({ target: [a.employeeId, a.year], set: { hundredths } });
    },
    async holiday(c: C, date: string, name: string | null) {
      if (!(await actor(c)).admin) throw new Error("FORBIDDEN");
      z.iso.date().parse(date);
      if (name === null) {
        await db.delete(h).where(eq(h.date, date));
        return;
      }
      const value = z.string().trim().min(1).max(150).parse(name);
      await db
        .insert(h)
        .values({ date, name: value })
        .onConflictDoUpdate({ target: h.date, set: { name: value } });
    },
  };
}
