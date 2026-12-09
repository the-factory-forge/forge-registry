import "../drive-storage/register.mjs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

import { eq, inArray } from "drizzle-orm";
import { pgTable, text } from "drizzle-orm/pg-core";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import { createProjectTimeDeletion } from "../../registry/components/connectors/projects-time-tracking/server.ts";
import { createTimeTrackingSchema } from "../../registry/components/plugins/time-tracking/server/schema.ts";
import { sharedCategories } from "../../registry/components/utils/category-schema.ts";
import { pluginLocks } from "../../registry/components/utils/database.ts";
import { generatedMigration } from "./migrations.mjs";

await test("project deletion resolves time atomically with consent and authorization", async (t) => {
  const url =
    process.env.TEST_DATABASE_URL ??
    "postgres://drive_test:local_drive_test_only@127.0.0.1:55439/drive_test";
  const namespace = "project_time_" + randomUUID().replaceAll("-", "");
  const setup = postgres(url, { max: 1, onnotice: () => {} });
  await setup.unsafe("CREATE SCHEMA " + namespace);
  const pool = postgres(url, { connection: { search_path: namespace } });
  const db = drizzle({ client: pool });
  t.after(async () => {
    await pool.end();
    await setup.unsafe("DROP SCHEMA " + namespace + " CASCADE");
    await setup.end();
  });

  const staff = pgTable("staff", { id: text().primaryKey() });
  const projects = pgTable("project", { id: text().primaryKey() });
  const { timeEntries } = createTimeTrackingSchema(staff, projects);
  for (const statement of await generatedMigration(
    {},
    { staff, projects, timeEntries, sharedCategories, pluginLocks },
  )) {
    await pool.unsafe(statement.replaceAll('"public".', ""));
  }
  await db.insert(staff).values([{ id: "employee" }, { id: "other" }]);
  await db
    .insert(projects)
    .values(["empty", "source", "target", "internal", "blocked"].map((id) => ({ id })));
  const [entry] = await db
    .insert(timeEntries)
    .values({
      id: "running",
      projectId: "source",
      employeeId: "other",
      start: 100,
      taskName: "Running timer",
      billable: true,
    })
    .returning();
  await db.insert(timeEntries).values({
    id: "completed",
    projectId: "blocked",
    employeeId: "employee",
    start: 100,
    end: 200,
  });

  let allowBlockedDeletion = false;
  const service = createProjectTimeDeletion({
    db,
    timeEntries,
    staff: async (id) => (id === "guest" ? null : { id, admin: id === "admin" }),
    async authorizeDelete(actor, id, tx, removing) {
      if (actor === "denied") return false;
      const query = tx.select().from(projects).where(eq(projects.id, id));
      const [project] = await (removing ? query.for("update") : query);
      return !!project;
    },
    async transferTargets(_, id, billable, tx) {
      const targets = await tx
        .select()
        .from(projects)
        .where(inArray(projects.id, billable ? [id, "target"] : [id, "target", "internal"]));
      return targets.map(({ id }) => ({ id, name: id }));
    },
    async deleteProject(id, tx) {
      if (id === "blocked" && !allowBlockedDeletion) throw new Error("Other project dependency");
      await tx.delete(projects).where(eq(projects.id, id));
    },
  });
  const admin = service.client("admin");
  const employee = service.client("employee");
  const transfer = { action: "transfer", count: 1, targetId: "target" };

  assert.equal(await service.client("guest").details("source"), null);
  assert.equal(await service.client("denied").details("source"), null);
  assert.equal(await service.client("denied").remove("source", transfer), "forbidden");
  assert.deepEqual(await employee.details("source"), { count: 1, canManage: false, targets: [] });
  assert.equal(await employee.remove("source", transfer), "forbidden");
  assert.deepEqual(await admin.details("source"), {
    count: 1,
    canManage: true,
    targets: [{ id: "target", name: "target" }],
  });
  assert.equal(await admin.remove("source"), "changed");
  assert.equal(await admin.remove("source", { ...transfer, count: 2 }), "changed");
  assert.equal(await admin.remove("source", { ...transfer, targetId: "source" }), "invalid-target");
  assert.equal(
    await admin.remove("source", { ...transfer, targetId: "internal" }),
    "invalid-target",
  );
  assert.equal(await admin.remove("source", transfer), "deleted");
  assert.deepEqual(await db.select().from(timeEntries).where(eq(timeEntries.id, "running")), [
    { ...entry, projectId: "target" },
  ]);
  assert.equal(await admin.details("source"), null);
  assert.equal(await employee.remove("empty"), "deleted");

  const discard = { action: "delete", count: 1 };
  await assert.rejects(employee.remove("blocked", discard), /Other project dependency/);
  assert.equal((await employee.details("blocked")).count, 1);
  allowBlockedDeletion = true;
  assert.equal(await employee.remove("blocked", discard), "deleted");
  assert.deepEqual(await db.select().from(timeEntries).where(eq(timeEntries.id, "completed")), []);
});
