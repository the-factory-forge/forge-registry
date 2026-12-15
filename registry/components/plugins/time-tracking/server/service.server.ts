import { randomUUID } from "node:crypto";

import { and, asc, desc, eq, gt, inArray, isNull, lt, lte, or } from "drizzle-orm";
import { z } from "zod";

import {
  dashboardPeriod,
  recentEntryLimit,
  summarizeTeamTime,
  type DashboardScope,
} from "@/components/plugins/time-tracking/dashboard-model";
import {
  entryDetails,
  entryInput,
  type EntryDetails,
  type TimerMode,
  timerMode,
  timerStartDetails,
  entryVersion,
  monday,
  planEntry,
  weekBounds,
  type EntryInput,
  type SaveResult,
  type TimeEntry,
  type TimeSheet,
} from "@/components/plugins/time-tracking/model";
import type { createTimeTrackingSchema } from "@/components/plugins/time-tracking/server/schema";
import {
  createCategoryService,
  lockSharedCategories,
  importCategoryTree,
  type CategoryUsageAdapter,
} from "@/components/utils/category-storage.server";
import {
  lockPlugin,
  type DatabaseTransaction,
  type PluginDatabase,
} from "@/components/utils/database";
import { CategoryError, type NamedCategory } from "@/components/utils/named-category";

/** Run inside the host migration after releasing the legacy assignment foreign key. */
export function importTimeCategories(
  tx: DatabaseTransaction,
  legacyRows: readonly NamedCategory[],
  { timeEntryCategories }: ReturnType<typeof createTimeTrackingSchema>,
) {
  return importCategoryTree(tx, "time-tracking", legacyRows, async (tx, changed) => {
    for (const [from, to] of changed) {
      await tx
        .update(timeEntryCategories)
        .set({ categoryId: to })
        .where(eq(timeEntryCategories.categoryId, from));
    }
  });
}

export function timeCategoryUsage({
  timeEntryCategories: assignments,
}: ReturnType<typeof createTimeTrackingSchema>): CategoryUsageAdapter {
  return {
    key: "time-tracking",
    async inUse(tx, id) {
      const rows = await tx
        .select({ id: assignments.entryId })
        .from(assignments)
        .where(eq(assignments.categoryId, id))
        .limit(1);
      return rows.length > 0;
    },
    async reparent() {
      // Time entries store the category ID, which is stable across moves.
    },
    async replace(tx, sourceId, replacement) {
      for (;;) {
        const rows = await tx
          .select({ entryId: assignments.entryId })
          .from(assignments)
          .where(eq(assignments.categoryId, sourceId))
          .limit(250);
        if (!rows.length) return;
        await tx
          .insert(assignments)
          .values(rows.map(({ entryId }) => ({ entryId, categoryId: replacement.id })))
          .onConflictDoNothing();
        await tx.delete(assignments).where(
          and(
            eq(assignments.categoryId, sourceId),
            inArray(
              assignments.entryId,
              rows.map((r) => r.entryId),
            ),
          ),
        );
      }
    },
  };
}

interface Options<C> {
  categoryAdapters?: readonly CategoryUsageAdapter[];
  db: PluginDatabase;
  schema: ReturnType<typeof createTimeTrackingSchema>;
  zone: string;
  /** Resolve fresh staff membership; return null for customers or missing sessions. */
  staff(this: void, context: C): Promise<{ id: string; admin: boolean } | null>;
  /** Staff and readable projects on this site, resolved on the server. */
  dashboardScope?(this: void, context: C): Promise<DashboardScope>;
  canUseProject(
    this: void,
    context: C,
    projectId: string,
    tx: DatabaseTransaction,
  ): Promise<boolean>;
  canMarkBillable?(
    this: void,
    context: C,
    projectId: string,
    tx: DatabaseTransaction,
  ): Promise<boolean>;
  isEmployee(this: void, id: string): Promise<boolean>;
}
export function createTimeTrackingService<C>({
  db,
  schema,
  categoryAdapters = [timeCategoryUsage(schema)],
  zone,
  staff,
  dashboardScope,
  canUseProject,
  canMarkBillable,
  isEmployee,
}: Options<C>) {
  const {
    timeEntries: t,
    timeEntryCategories: assignments,
    timeCategories,
    weeklyTargets: w,
  } = schema;
  const project = async (context: C, id: string | null, tx: DatabaseTransaction) => {
    if (id !== null && !(await canUseProject(context, z.string().min(1).max(250).parse(id), tx)))
      throw new Error("FORBIDDEN");
  };
  async function resolveBillable(
    context: C,
    projectId: string | null,
    requested: boolean | undefined,
    tx: DatabaseTransaction,
  ) {
    if (requested === false) return false;
    const allowed =
      projectId !== null &&
      (canMarkBillable ? await canMarkBillable(context, projectId, tx) : true);
    if (requested && !allowed) throw new Error("FORBIDDEN");
    return allowed;
  }
  async function withCategories(tx: DatabaseTransaction, rows: (typeof t.$inferSelect)[]) {
    const grouped = new Map<string, string[]>();
    // Short timers can produce more entries than SQLite allows in one IN list.
    for (let i = 0; i < rows.length; i += 500) {
      const ids = rows.slice(i, i + 500).map((row) => row.id);
      const links = await tx.select().from(assignments).where(inArray(assignments.entryId, ids));
      for (const { entryId, categoryId } of links) {
        const categories = grouped.get(entryId) ?? [];
        categories.push(categoryId);
        grouped.set(entryId, categories);
      }
    }
    return rows.map((row) => ({ ...row, categoryIds: (grouped.get(row.id) ?? []).sort() }));
  }
  async function validateCategories(tx: DatabaseTransaction, ids?: string[]) {
    if (!ids?.length) return;
    const found = await tx
      .select({ id: timeCategories.id })
      .from(timeCategories)
      .where(inArray(timeCategories.id, ids));
    if (found.length !== ids.length) throw new CategoryError("INVALID");
  }
  async function assignCategories(
    tx: DatabaseTransaction,
    entryId: string,
    ids: readonly string[],
  ) {
    await tx.delete(assignments).where(eq(assignments.entryId, entryId));
    if (ids.length)
      await tx.insert(assignments).values(ids.map((categoryId) => ({ entryId, categoryId })));
  }
  async function actor(context: C) {
    const person = await staff(context);
    if (!person) throw new Error("FORBIDDEN");
    return person;
  }
  const categories = createCategoryService({
    db,
    isStaff: async (context: C) => Boolean(await staff(context)),
    adapters: categoryAdapters,
  });
  return {
    ...categories,
    async dashboard(context: C) {
      const viewer = await actor(context);
      if (!dashboardScope) throw new Error("FORBIDDEN");
      const scope = await dashboardScope(context);
      if (!scope.employees.some((e) => e.id === viewer.id)) throw new Error("FORBIDDEN");
      const now = Date.now();
      const { first } = dashboardPeriod(zone, now);
      const from = first.toZonedDateTime(zone).epochMilliseconds;
      const visible = and(
        inArray(
          t.employeeId,
          scope.employees.map((e) => e.id),
        ),
        or(
          isNull(t.projectId),
          scope.projects.length
            ? inArray(
                t.projectId,
                scope.projects.map((p) => p.id),
              )
            : undefined,
        ),
        lte(t.start, now),
      );
      const recentIds = db
        .select({ id: t.id })
        .from(t)
        .where(visible)
        .orderBy(desc(t.start), desc(t.id))
        .limit(recentEntryLimit);
      const rows = await db
        .select()
        .from(t)
        .where(and(visible, or(isNull(t.end), gt(t.end, from), inArray(t.id, recentIds))))
        .orderBy(desc(t.start), desc(t.id));
      return summarizeTeamTime(rows, rows.slice(0, recentEntryLimit), scope, zone, now);
    },
    async running(this: void, context: C): Promise<TimeEntry | null> {
      const { id } = await actor(context);
      const [entry] = await db
        .select()
        .from(t)
        .where(and(eq(t.employeeId, id), isNull(t.end)))
        .limit(1);
      return entry ? (await withCategories(db, [entry]))[0] : null;
    },
    async sheet(context: C, date: string, employeeId?: string): Promise<TimeSheet> {
      const person = await actor(context);
      const id = employeeId ?? person.id;
      if (id !== person.id && (!person.admin || !(await isEmployee(id))))
        throw new Error("FORBIDDEN");
      const week = monday(z.iso.date().parse(date)),
        [from, until] = weekBounds(week, zone);
      return db.transaction(async (tx) => {
        await lockPlugin(tx, "time:" + id);
        const rows = await withCategories(
          tx,
          await tx
            .select()
            .from(t)
            .where(
              and(
                eq(t.employeeId, id),
                or(isNull(t.end), and(lt(t.start, until), gt(t.end, from))),
              ),
            )
            .orderBy(asc(t.start)),
        );
        const [normal] = await tx
          .select()
          .from(w)
          .where(and(eq(w.employeeId, id), eq(w.singleWeek, false), lte(w.week, week)))
          .orderBy(desc(w.week))
          .limit(1);
        const [override] = await tx
          .select()
          .from(w)
          .where(and(eq(w.employeeId, id), eq(w.singleWeek, true), eq(w.week, week)));
        return {
          entries: rows.filter((row) => row.start < until && (row.end === null || row.end > from)),
          running: rows.find((row) => row.end === null) ?? null,
          normalTarget: normal?.minutes ?? null,
          target: override?.minutes ?? normal?.minutes ?? null,
        };
      });
    },
    async timer(
      context: C,
      projectId: string | null,
      expectedRunning: string | null,
      details?: EntryDetails,
      mode?: TimerMode,
    ) {
      const { id } = await actor(context);
      if (mode !== undefined) timerMode.parse(mode);
      const starting =
        mode === "start" || (mode !== "update" && mode !== "stop" && projectId !== null);
      const { categoryIds, ...value } = (starting ? timerStartDetails : entryDetails).parse(
        details ?? {},
      );
      await db.transaction(async (tx) => {
        await lockSharedCategories(tx, "time-tracking");
        await lockPlugin(tx, "time:" + id);
        const [running] = await withCategories(
          tx,
          await tx
            .select()
            .from(t)
            .where(and(eq(t.employeeId, id), isNull(t.end))),
        );
        if ((running ? entryVersion(running) : null) !== expectedRunning)
          throw new Error("STALE_ENTRY");
        await validateCategories(tx, categoryIds);
        if (mode === "update" || mode === "stop") {
          if (!running) throw new Error("STALE_ENTRY");
          if (mode === "update" || projectId !== running.projectId) {
            await project(context, running.projectId, tx);
            await project(context, projectId, tx);
          }
          value.billable =
            projectId === running.projectId && running.billable && value.billable !== false
              ? true
              : await resolveBillable(
                  context,
                  projectId,
                  value.billable ??
                    (projectId === running.projectId ? running.billable : undefined),
                  tx,
                );
          if (mode === "update") {
            await tx
              .update(t)
              .set({ ...value, projectId })
              .where(eq(t.id, running.id));
            if (categoryIds) await assignCategories(tx, running.id, categoryIds);
            return;
          }
        }
        if (running?.projectId === projectId && mode === undefined && projectId !== null) return;
        if (starting) {
          await project(context, projectId, tx);
          value.billable = await resolveBillable(context, projectId, value.billable, tx);
        }
        const now = Date.now();
        if (running) {
          if (!starting && !running.billable && value.billable)
            await resolveBillable(context, running.projectId, value.billable, tx);
          if (now < running.start) throw new Error("INVALID_TIME");
          if (now === running.start) await tx.delete(t).where(eq(t.id, running.id));
          else {
            await tx
              .update(t)
              .set({
                end: now,
                ...(!starting ? value : {}),
                ...(mode === "stop" ? { projectId } : {}),
              })
              .where(eq(t.id, running.id));
            if (!starting && categoryIds) await assignCategories(tx, running.id, categoryIds);
          }
        }
        if (starting) {
          const entryId = randomUUID();
          await tx
            .insert(t)
            .values({ employeeId: id, id: entryId, projectId, start: now, ...value });
          await assignCategories(tx, entryId, categoryIds ?? []);
        }
      });
    },
    async save(context: C, input: EntryInput, confirmation?: string): Promise<SaveResult> {
      const { id } = await actor(context);
      const value = entryInput.parse(input);
      return db.transaction(async (tx) => {
        await lockSharedCategories(tx, "time-tracking");
        await lockPlugin(tx, "time:" + id);
        await project(context, value.projectId, tx);
        if (value.original) await project(context, value.original.projectId, tx);
        await validateCategories(tx, value.categoryIds);
        const rows = await withCategories(
          tx,
          await tx
            .select()
            .from(t)
            .where(
              and(
                eq(t.employeeId, id),
                or(
                  value.original ? eq(t.id, value.original.id) : undefined,
                  and(lt(t.start, value.end), or(isNull(t.end), gt(t.end, value.start))),
                ),
              ),
            ),
        );
        if (!value.original?.billable || value.original.projectId !== value.projectId)
          value.billable = await resolveBillable(
            context,
            value.projectId,
            value.billable ?? (value.original ? !!value.original.billable : undefined),
            tx,
          );
        const result = planEntry(rows, value, Date.now(), confirmation);
        if (!result.saved) return result;
        if (result.remove.length)
          await tx.delete(t).where(and(eq(t.employeeId, id), inArray(t.id, result.remove)));
        for (const { categoryIds = [], ...row } of result.replacements) {
          const entryId = row.id ?? randomUUID();
          await tx.insert(t).values({ ...row, id: entryId, employeeId: id });
          await assignCategories(tx, entryId, categoryIds);
        }
        return { saved: true };
      });
    },
    async deleteRunning(this: void, context: C, expectedVersion: string) {
      const { id } = await actor(context);
      const expected = z.string().min(1).max(8192).parse(expectedVersion);
      await db.transaction(async (tx) => {
        await lockSharedCategories(tx, "time-tracking");
        await lockPlugin(tx, "time:" + id);
        const where = and(eq(t.employeeId, id), isNull(t.end));
        const [entry] = await withCategories(tx, await tx.select().from(t).where(where));
        if (!entry || entryVersion(entry) !== expected) throw new Error("STALE_ENTRY");
        await project(context, entry.projectId, tx);
        await tx.delete(t).where(and(where, eq(t.id, entry.id)));
      });
    },
    async deleteEntry(context: C, entryId: string, expectedVersion: string) {
      const { id } = await actor(context);
      const input = z
        .object({
          entryId: z.uuid(),
          expectedVersion: z.string().min(1).max(8192),
        })
        .parse({ entryId, expectedVersion });
      await db.transaction(async (tx) => {
        await lockSharedCategories(tx, "time-tracking");
        await lockPlugin(tx, "time:" + id);
        const where = and(eq(t.employeeId, id), eq(t.id, input.entryId));
        const [entry] = await withCategories(tx, await tx.select().from(t).where(where));
        if (!entry || entry.end === null || entryVersion(entry) !== input.expectedVersion)
          throw new Error("STALE_ENTRY");
        await project(context, entry.projectId, tx);
        await tx.delete(t).where(where);
      });
    },
    async setTarget(
      context: C,
      employeeId: string,
      date: string,
      singleWeek: boolean,
      minutes: number,
    ) {
      const person = await actor(context);
      if (!person.admin || !(await isEmployee(employeeId))) throw new Error("FORBIDDEN");
      const week = monday(z.iso.date().parse(date));
      z.boolean().parse(singleWeek);
      z.number().int().min(0).max(10080).parse(minutes);
      await db.transaction(async (tx) => {
        await lockPlugin(tx, "time:" + employeeId);
        await tx
          .insert(w)
          .values({ employeeId, week, singleWeek, minutes })
          .onConflictDoUpdate({ target: [w.employeeId, w.week, w.singleWeek], set: { minutes } });
      });
    },
  };
}
