import "../drive-storage/register.mjs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

import { drizzle } from "drizzle-orm/libsql";
import { sqliteTable, text } from "drizzle-orm/sqlite-core";

import {
  createLeaveSchema,
  createLeaveService,
} from "../../registry/components/plugins/time-tracking/leave/server.ts";
import { entryVersion } from "../../registry/components/plugins/time-tracking/model.ts";
import { createTimeTrackingSchema } from "../../registry/components/plugins/time-tracking/server/schema.ts";
import { createTimeTrackingService } from "../../registry/components/plugins/time-tracking/server/service.server.ts";
import { initializeStorage, sqliteFixture } from "./migrations.mjs";

await test("employee time and leave survive reads, enforce permissions and serialize concurrent changes", async (t) => {
  const pool = await sqliteFixture(t);
  const db = drizzle({ client: pool.client });
  const user = sqliteTable("staff", { id: text().primaryKey() }),
    project = sqliteTable("project", { id: text().primaryKey() });
  const schema = createTimeTrackingSchema(user, project),
    leaveSchema = createLeaveSchema(user);
  await initializeStorage(pool, "time.fixture");
  await db.insert(user).values(["a", "b", "admin", "manager"].map((id) => ({ id })));
  await db.insert(project).values([{ id: "client" }, { id: "internal" }]);
  const options = {
    db,
    staff: async (id) =>
      id === "guest" ? null : { id, admin: id === "admin", canApprove: id === "manager" },
    isEmployee: async (id) => ["a", "b", "manager", "admin"].includes(id),
  };
  const time = createTimeTrackingService({
    ...options,
    schema,
    zone: "UTC",
    dashboardScope: async () => ({
      employees: [
        { id: "a", name: "A" },
        { id: "b", name: "B" },
      ],
      projects: [{ id: "client", name: "Client" }],
    }),
    canMarkBillable: async (_, id) => id !== "internal",
    canUseProject: async (_, id) => ["client", "internal"].includes(id),
  });
  const leave = createLeaveService({ ...options, schema: leaveSchema });
  await t.test(
    "timer stops and switches retain every elapsed millisecond and exact boundary",
    async (t) => {
      let now = Date.parse("2026-11-24T12:00Z");
      t.mock.method(Date, "now", () => now);
      for (const duration of [0, 1, 59999, 60000, 60001]) {
        for (const destination of [null, "internal", "client"]) {
          await time.timer("manager", "client", null, { taskName: "Review" });
          const running = (await time.sheet("manager", "2026-11-24")).running;
          now += duration;
          await time.timer(
            "manager",
            destination,
            entryVersion(running),
            destination ? { taskName: "Planning" } : undefined,
            "new-entry",
          );
          const closed = await pool`select * from time_entry where id = ${running.id}`;
          assert.equal(closed.length, duration === 0 ? 0 : 1);
          if (closed.length)
            assert.equal(Number(closed[0].ended_at_ms) - Number(closed[0].started_at_ms), duration);
          const next = (await time.sheet("manager", "2026-11-24")).running;
          assert.equal(next?.projectId ?? null, destination);
          if (next) {
            assert.equal(next.start, now);
            await time.timer("manager", null, entryVersion(next));
          }
        }
      }
    },
  );
  await t.test(
    "deleting a running timer removes only the employee’s reviewed active entry",
    async (t) => {
      const owner = "extension-owner",
        peer = "extension-peer";
      await db.insert(user).values([{ id: owner }, { id: peer }]);
      let now = Date.parse("2026-11-24T09:00Z");
      t.mock.method(Date, "now", () => now);
      await time.timer(owner, "client", null, { taskName: "Design" });
      const first = await time.running(owner);
      now += 60000;
      await time.timer(owner, "internal", entryVersion(first), { taskName: "Meeting" });
      const active = await time.running(owner);
      const reviewed = entryVersion(active);
      const [completed] = await pool`select * from time_entry where id = ${first.id}`;
      await time.timer(peer, "client", null, { taskName: "Review" });
      const other = await time.running(peer);
      now += 120000;
      const restricted = createTimeTrackingService({
        ...options,
        schema,
        zone: "UTC",
        canUseProject: async () => false,
      });
      await assert.rejects(time.deleteRunning("guest", reviewed), /FORBIDDEN/);
      await assert.rejects(restricted.deleteRunning(owner, reviewed), /FORBIDDEN/);
      await assert.rejects(time.deleteRunning(peer, reviewed), /STALE_ENTRY/);
      await assert.rejects(time.deleteRunning(owner, entryVersion(first)), /STALE_ENTRY/);
      assert.deepEqual(await time.running(owner), active);
      const attempts = await Promise.allSettled([
        time.deleteRunning(owner, reviewed),
        time.deleteRunning(owner, reviewed),
      ]);
      assert.equal(attempts.filter((result) => result.status === "fulfilled").length, 1);
      assert.match(
        attempts.find((result) => result.status === "rejected").reason.message,
        /STALE_ENTRY/,
      );
      assert.equal(await time.running(owner), null);
      assert.equal((await pool`select id from time_entry where id = ${active.id}`).length, 0);
      assert.deepEqual((await pool`select * from time_entry where id = ${first.id}`)[0], completed);
      assert.deepEqual(await time.running(peer), other);
    },
  );
  const date = "2026-11-25",
    start = Date.parse(date + "T09:00Z"),
    hour = 3600000;
  await time.timer("manager", null, null, undefined, "start");
  const unnamed = await time.running("manager");
  assert.equal(unnamed.taskName, "");
  await time.timer("manager", null, entryVersion(unnamed));
  assert.equal(await time.running("manager"), null);
  await time.timer("manager", "client", null, { taskName: "  First  " });
  const original = (await time.sheet("manager", date)).running;
  assert.equal(original.taskName, "  First  ");
  await assert.rejects(
    time.timer("manager", "internal", entryVersion(original), { taskName: "s".repeat(251) }),
    /taskName/,
  );
  await assert.rejects(
    time.timer(
      "manager",
      "client",
      entryVersion(original),
      { taskName: "s".repeat(251) },
      "new-entry",
    ),
    /taskName/,
  );
  assert.deepEqual(await time.running("manager"), original);
  assert.equal(await time.running("a"), null);
  await assert.rejects(time.running("guest"), /FORBIDDEN/);
  await time.timer("manager", "client", entryVersion(original), { taskName: "Next" }, "new-entry");
  const switched = (await time.sheet("manager", date)).running;
  assert.notEqual(switched.id, original.id);
  assert.equal(switched.taskName, "Next");
  await assert.rejects(
    time.timer("manager", "client", entryVersion(original), { taskName: "Stale" }, "new-entry"),
    /STALE_ENTRY/,
  );
  await time.timer("manager", null, entryVersion(switched));
  assert.equal(await time.running("manager"), null);
  const rootInput = { name: "Client work", parentId: null };
  await assert.rejects(time.categories("guest"), /FORBIDDEN/);
  await assert.rejects(time.saveCategory("guest", rootInput), /FORBIDDEN/);
  const root = await time.saveCategory("manager", rootInput);
  await assert.rejects(
    time.saveCategory("admin", { ...rootInput, name: "CLIENT WORK" }),
    /CATEGORY_NAME_TAKEN/,
  );
  const child = await time.saveCategory("admin", {
    name: "Review",
    parentId: root.id,
    translations: { fr: "Relecture" },
  });
  assert.equal((await time.categories("a")).length, 2);
  await assert.rejects(
    time.saveCategory("admin", { name: "Too deep", parentId: child.id }),
    /INVALID/,
  );
  await assert.rejects(time.deleteCategory("admin", root.id, root.version), /CATEGORY_IN_USE/);
  const spare = await time.saveCategory("admin", { name: "Spare", parentId: null });
  const renamed = await time.saveCategory("admin", { name: "Other", parentId: null }, spare);
  await assert.rejects(time.deleteCategory("admin", spare.id, spare.version), /CONFLICT/);
  await time.deleteCategory("admin", renamed.id, renamed.version);
  const input = {
    categoryIds: [child.id],
    projectId: "client",
    taskName: "Workshop",
    start,
    end: start + 3 * hour,
  };
  await assert.rejects(time.save("guest", input), /FORBIDDEN/);
  await assert.rejects(time.save("a", { ...input, projectId: "secret" }), /FORBIDDEN/);
  await time.save("a", input);
  await time.save("b", { ...input, billable: false });
  await time.save("admin", input);
  const short = {
    projectId: null,
    start: start - 120000,
    end: start - 119999,
    taskName: "One millisecond",
  };
  assert.deepEqual(await time.save("a", short), { saved: true });
  const savedShort = (await time.sheet("a", date)).entries.find(
    (e) => e.taskName === short.taskName,
  );
  assert.equal(savedShort.end - savedShort.start, 1);
  await time.deleteEntry("a", savedShort.id, entryVersion(savedShort));
  const exactMinute = { projectId: "client", start: start - 60000, end: start };
  assert.deepEqual(await time.save("manager", exactMinute), { saved: true });
  assert.equal(
    (await time.sheet("manager", date)).entries.some(
      (e) => e.start === exactMinute.start && e.end === exactMinute.end,
    ),
    true,
  );
  await assert.rejects(time.dashboard("guest"), /FORBIDDEN/);
  await assert.rejects(time.dashboard("manager"), /FORBIDDEN/);
  const dashboard = await time.dashboard("a");
  assert.deepEqual(dashboard.recent.map((row) => row.employee).sort(), ["A", "B"]);
  const meeting = { projectId: "internal", start: start + hour, end: start + 1.5 * hour };
  await assert.rejects(time.save("a", { ...meeting, billable: true }), /FORBIDDEN/);
  const review = await time.save("a", meeting);
  assert.equal(review.saved, false);
  assert.equal(review.conflicts.length, 1);
  await time.save("a", meeting, review.token);
  assert.deepEqual(
    (await time.sheet("a", date)).entries.map((e) => [e.taskName, e.billable]),
    [
      ["Workshop", true],
      ["", false],
      ["Workshop", true],
    ],
  );
  assert.deepEqual(
    (await time.sheet("a", date)).entries.map((e) => e.categoryIds),
    [[child.id], [], [child.id]],
  );
  await assert.rejects(time.deleteCategory("admin", child.id, child.version), /CATEGORY_IN_USE/);
  const moved = await time.saveCategory("admin", { name: "Review", parentId: null }, child);
  assert.equal(moved.id, child.id);
  assert.equal(moved.parentId, null);
  const [assigned] = (await time.sheet("b", date)).entries;
  assert.deepEqual(assigned.categoryIds, [moved.id]);
  assert.equal(assigned.billable, false);
  await time.save("b", {
    projectId: assigned.projectId,
    start: assigned.start,
    end: assigned.end,
    categoryIds: [],
    original: assigned,
  });
  assert.equal((await time.sheet("b", date)).entries[0].billable, false);
  assert.deepEqual((await time.sheet("b", date)).entries[0].categoryIds, []);
  const toDelete = (await time.sheet("b", date)).entries[0];
  await assert.rejects(time.deleteEntry("guest", toDelete.id, entryVersion(toDelete)), /FORBIDDEN/);
  await assert.rejects(time.deleteEntry("a", toDelete.id, entryVersion(toDelete)), /STALE_ENTRY/);
  await assert.rejects(
    time.deleteEntry("admin", toDelete.id, entryVersion(toDelete)),
    /STALE_ENTRY/,
  );
  await assert.rejects(time.deleteEntry("b", "invalid", entryVersion(toDelete)));
  await assert.rejects(time.deleteEntry("b", toDelete.id, null));
  const restricted = createTimeTrackingService({
    ...options,
    schema,
    zone: "UTC",
    canUseProject: async () => false,
  });
  await assert.rejects(
    restricted.deleteEntry("b", toDelete.id, entryVersion(toDelete)),
    /FORBIDDEN/,
  );
  await assert.rejects(time.deleteEntry("b", assigned.id, entryVersion(assigned)), /STALE_ENTRY/);
  assert.equal((await time.sheet("b", date)).entries.length, 1);
  const deletions = await Promise.allSettled([
    time.deleteEntry("b", toDelete.id, entryVersion(toDelete)),
    time.deleteEntry("b", toDelete.id, entryVersion(toDelete)),
  ]);
  assert.equal(deletions.filter((result) => result.status === "fulfilled").length, 1);
  assert.equal((await time.sheet("b", date)).entries.length, 0);
  assert.equal((await time.sheet("a", date)).entries.length, 3);
  await assert.rejects(time.sheet("b", date, "a"), /FORBIDDEN/);
  await assert.rejects(time.setTarget("manager", "a", date, true, 1920), /FORBIDDEN/);
  await time.setTarget("admin", "a", date, false, 2400);
  await time.setTarget("admin", "a", date, true, 1920);
  assert.equal((await time.sheet("admin", date, "a")).target, 1920);
  assert.equal((await time.sheet("a", "2026-12-02")).target, 2400);
  await assert.rejects(
    time.timer("a", "internal", null, { taskName: "Meeting", billable: true }),
    /FORBIDDEN/,
  );
  const starts = await Promise.allSettled([
    time.timer("a", "internal", null, { taskName: "Meeting" }),
    time.timer("a", "client", null, { taskName: "Review" }),
  ]);
  assert.equal(starts.filter((r) => r.status === "fulfilled").length, 1);
  const active = (await time.sheet("a", date)).running,
    other = active.projectId === "client" ? "internal" : "client";
  assert.equal(active.billable, active.projectId === "client");
  await assert.rejects(time.deleteEntry("a", active.id, entryVersion(active)), /STALE_ENTRY/);
  assert.equal((await time.sheet("a", date)).running.id, active.id);
  await time.timer("a", other, entryVersion(active), {
    categoryIds: [child.id],
    taskName: "Follow-up",
  });
  const next = (await time.sheet("a", date)).running;
  assert.equal(next.projectId, other);
  assert.equal(next.taskName, "Follow-up");
  assert.deepEqual(next.categoryIds, [child.id]);
  assert.equal(next.billable, other === "client");
  await assert.rejects(time.timer("a", null, entryVersion(active)), /STALE_ENTRY/);
  if (other === "internal")
    await assert.rejects(
      time.timer("a", null, entryVersion(next), { billable: true }),
      /FORBIDDEN/,
    );
  const clock = t.mock.method(Date, "now", () => next.start + 60000);
  await time.timer("a", null, entryVersion(next), {
    taskName: "Finished follow-up",
    billable: false,
  });
  clock.mock.restore();
  const [closed] = await pool`select task_name, billable from time_entry where id = ${next.id}`;
  assert.deepEqual({ ...closed }, { task_name: "Finished follow-up", billable: 0 });
  await t.test(
    "unassigned timers accept later metadata without losing elapsed time or categories",
    async (t) => {
      let now = Date.parse("2026-12-01T10:00Z");
      t.mock.method(Date, "now", () => now);
      await time.timer("b", null, null, undefined, "start");
      const blank = await time.running("b");
      assert.equal(blank.taskName, "");
      assert.equal(blank.projectId, null);
      assert.equal(blank.billable, false);
      const ids = [root.id, child.id].sort((a, b) => a.localeCompare(b));
      now += 120000;
      await time.timer(
        "b",
        "client",
        entryVersion(blank),
        { taskName: "  Exact text  ", categoryIds: [...ids, ids[0]] },
        "update",
      );
      const assigned = await time.running("b");
      assert.equal(assigned.id, blank.id);
      assert.equal(assigned.start, blank.start);
      assert.equal(assigned.taskName, "  Exact text  ");
      assert.deepEqual(assigned.categoryIds, ids);
      assert.equal(assigned.billable, true);
      await assert.rejects(time.timer("b", null, entryVersion(blank), {}, "update"), /STALE_ENTRY/);
      await assert.rejects(
        time.timer("b", "secret", entryVersion(assigned), {}, "update"),
        /FORBIDDEN/,
      );
      await assert.rejects(
        time.timer(
          "b",
          "client",
          entryVersion(assigned),
          { categoryIds: [randomUUID()] },
          "update",
        ),
        /INVALID/,
      );
      await assert.rejects(time.timer("guest", null, null, {}, "start"), /FORBIDDEN/);
      await assert.rejects(
        time.timer("b", null, entryVersion(assigned), { billable: true }, "update"),
        /FORBIDDEN/,
      );
      await time.timer("b", null, entryVersion(assigned), { billable: false }, "update");
      const unassigned = await time.running("b");
      assert.equal(unassigned.id, blank.id);
      assert.deepEqual(unassigned.categoryIds, ids);
      assert.equal(
        (await time.dashboard("b")).recent.some((e) => e.id === blank.id && e.projectId === null),
        true,
      );
      const replacement = await time.saveCategory("admin", { name: "Combined", parentId: null });
      await time.timer(
        "b",
        null,
        entryVersion(unassigned),
        { categoryIds: [...ids, replacement.id] },
        "update",
      );
      await assert.rejects(
        time.deleteCategory("admin", child.id, child.version, replacement.id),
        /CONFLICT/,
      );
      await time.deleteCategory("admin", moved.id, moved.version, replacement.id);
      const replaced = await time.running("b");
      assert.deepEqual(
        replaced.categoryIds,
        [root.id, replacement.id].sort((a, b) => a.localeCompare(b)),
      );
      await assert.rejects(time.timer("b", null, entryVersion(unassigned)), /STALE_ENTRY/);
      await assert.rejects(
        time.timer("b", "secret", entryVersion(replaced), {}, "stop"),
        /FORBIDDEN/,
      );
      await time.timer(
        "b",
        "internal",
        entryVersion(replaced),
        { taskName: "  Last fields  ", categoryIds: [root.id], billable: false },
        "stop",
      );
      assert.equal(await time.running("b"), null);
      const stopped = (await time.sheet("b", "2026-12-01")).entries.find((e) => e.id === blank.id);
      assert.equal(stopped.projectId, "internal");
      assert.equal(stopped.start, blank.start);
      assert.equal(stopped.taskName, "  Last fields  ");
      assert.deepEqual(stopped.categoryIds, [root.id]);
      const completed = (await time.sheet("b", "2026-12-01")).entries.find(
        (e) => e.id === blank.id,
      );
      assert.equal(completed.end - completed.start, 120000);
      assert.equal(completed.taskName, "  Last fields  ");
      await time.save("b", { ...completed, categoryIds: [], original: completed });
      const cleared = (await time.sheet("b", "2026-12-01")).entries.find((e) => e.id === blank.id);
      assert.deepEqual(cleared.categoryIds, []);
      await time.deleteEntry("b", cleared.id, entryVersion(cleared));
    },
  );
  await t.test("a busy week loads category links across SQLite batches", async () => {
    await db.insert(user).values({ id: "busy" });
    await pool`WITH RECURSIVE ticks(n) AS (
        SELECT 0 UNION ALL SELECT n+1 FROM ticks WHERE n<500
      )
      INSERT INTO time_entry (id, employee_id, started_at_ms, ended_at_ms)
      SELECT 'tick-' || n, 'busy', ${start} + n, ${start} + n + 1 FROM ticks`;
    await db.insert(schema.timeEntryCategories).values([
      { entryId: "tick-0", categoryId: root.id },
      { entryId: "tick-500", categoryId: root.id },
    ]);
    const { entries } = await time.sheet("busy", date);
    assert.equal(entries.length, 501);
    assert.deepEqual(
      entries.filter((entry) => entry.categoryIds.includes(root.id)).map((entry) => entry.id),
      ["tick-0", "tick-500"],
    );
  });
  const inputLeave = { from: date, through: date, days: 0.5 };
  await leave.request("a", inputLeave);
  await assert.rejects(leave.pending("a"), /FORBIDDEN/);
  const [request] = await leave.pending("manager");
  await assert.rejects(leave.review("a", request.id, "approved"), /FORBIDDEN/);
  const decisions = await Promise.allSettled([
    leave.review("manager", request.id, "approved"),
    leave.review("manager", request.id, "approved"),
  ]);
  assert.equal(decisions.filter((v) => v.status === "fulfilled").length, 1);
  await assert.rejects(leave.allowance("manager", "a", 2026, 20), /FORBIDDEN/);
  await leave.allowance("admin", "a", 2026, 20);
  await leave.holiday("admin", "2026-12-25", "Public holiday");
  const year = await leave.year("a", 2026);
  assert.equal(year.requests[0].status, "approved");
  assert.equal(year.allowance, 20);
  assert.equal(year.holidays.length, 1);
  await assert.rejects(leave.year("b", 2026, "a"), /FORBIDDEN/);
  await leave.holiday("admin", "2026-12-25", null);
  assert.equal((await leave.year("a", 2026)).holidays.length, 0);
});
