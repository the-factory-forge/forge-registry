import "../drive-storage/register.mjs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

import { eq } from "drizzle-orm";
import { pgTable, text, uuid } from "drizzle-orm/pg-core";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import * as blogTables from "../../registry/components/plugins/blogs/server/schema.ts";
import {
  blogCategoryUsage,
  createBlogsStorage,
} from "../../registry/components/plugins/blogs/server/storage.server.ts";
import {
  products,
  productCategoryAssignments,
} from "../../registry/components/plugins/products/server/schema.ts";
import {
  createProductsService,
  productCategoryUsage,
} from "../../registry/components/plugins/products/server/service.server.ts";
import { createTimeTrackingSchema } from "../../registry/components/plugins/time-tracking/server/schema.ts";
import { timeCategoryUsage } from "../../registry/components/plugins/time-tracking/server/service.server.ts";
import {
  categoryImports,
  createCategoryService,
  importCategoryTree,
  lockSharedCategories,
  sharedCategories,
} from "../../registry/components/utils/category-storage.server.ts";
import { pluginLocks } from "../../registry/components/utils/database.ts";
import { generatedMigration } from "./migrations.mjs";

const references = pgTable("category_reference_fixture", {
  id: uuid().primaryKey().defaultRandom(),
  categoryId: uuid("category_id")
    .notNull()
    .references(() => sharedCategories.id),
  label: text().notNull(),
});

async function fixture(t, tables = {}) {
  const namespace = "categories_" + randomUUID().replaceAll("-", "");
  const url = "postgres://drive_test:local_drive_test_only@127.0.0.1:55439/drive_test";
  const setup = postgres(url, { max: 1, onnotice: () => {} });
  const pool = postgres(url, { connection: { search_path: namespace }, onnotice: () => {} });
  t.after(async () => {
    await pool.end();
    await setup`drop schema if exists ${setup(namespace)} cascade`;
    await setup.end();
  });
  await setup`create schema ${setup(namespace)}`;
  const statements = await generatedMigration(
    {},
    { sharedCategories, categoryImports, pluginLocks, references, ...tables },
  );
  for (const statement of statements) await pool.unsafe(statement.replaceAll('"public".', ""));
  const db = drizzle({ client: pool });
  const adapter = {
    key: "fixture",
    async inUse(tx, id) {
      const rows = await tx.select().from(references).where(eq(references.categoryId, id)).limit(1);
      return rows.length > 0;
    },
    async replace(tx, id, replacement) {
      await tx
        .update(references)
        .set({ categoryId: replacement.id })
        .where(eq(references.categoryId, id));
    },
  };
  const service = (adapters = [adapter]) =>
    createCategoryService({
      db,
      adapters,
      isStaff: async (context) => context === "staff",
    });
  return { db, adapter, service };
}

const category = (name, parentId = null) => ({
  name,
  parentId,
  translations: { fr: "Traduction" },
});

await test("replacement and moves update current references across plugins while preserving history", async (t) => {
  const staff = pgTable("employee_fixture", { id: text().primaryKey() });
  const project = pgTable("project_fixture", { id: text().primaryKey() });
  const time = createTimeTrackingSchema(staff, project);
  const { db, service } = await fixture(t, {
    ...Object.fromEntries(
      Object.entries(blogTables).filter(([, table]) => table !== sharedCategories),
    ),
    products,
    productCategoryAssignments,
    staff,
    project,
    timeEntries: time.timeEntries,
  });
  const adapters = [productCategoryUsage, timeCategoryUsage(time), blogCategoryUsage("en")];
  const categories = service(adapters);
  const source = await categories.saveCategory("staff", category("Editorial"));
  const parent = await categories.saveCategory("staff", category("Publishing"));
  const target = await categories.saveCategory("staff", category("Print", parent.id));
  const privateCategory = await categories.saveCategory("staff", category("Internal work"));
  const authorize = async (context) => context === "staff";
  const catalog = createProductsService({ db, authorize, categoryAdapters: adapters });
  const productClient = catalog.client("staff");
  const product = await productClient.create({
    name: "Notebook",
    categoryIds: [source.id, target.id],
  });
  const publishedProduct = await productClient.setPublished(product.id, product.version, true);
  await productClient.create({ name: "Private prototype", categoryIds: [privateCategory.id] });
  await db.insert(staff).values({ id: "staff" });
  await db.insert(project).values({ id: "project" });
  await db.insert(time.timeEntries).values({
    id: "entry",
    employeeId: "staff",
    projectId: "project",
    start: 120000,
    end: 180000,
    categoryId: source.id,
    taskName: "Review",
    billable: true,
  });
  const blogs = createBlogsStorage({
    db,
    categoryAdapters: adapters,
    authorize,
    locales: ["en", "fr"],
    keyPrefix: "categories-test/blogs/",
    resolveEditor: async () => ({ id: "staff", name: "Editor" }),
  });
  const editor = blogs.client("staff");
  const revision = (article) => ({
    id: article.id,
    version: article.version,
    locale: "en",
    requestId: randomUUID(),
  });
  let article = await editor.create({
    title: "Announcement",
    locale: "en",
    requestId: randomUUID(),
  });
  article = await editor.save({
    ...revision(article),
    shared: { ...article.shared, categoryIds: [source.id] },
    content: { ...article.translations.en.draft, markdown: "Published text" },
  });
  article = await editor.publish(revision(article));
  article = await editor.save({
    ...revision(article),
    shared: { ...article.shared, categoryIds: [source.id, privateCategory.id] },
    content: { ...article.translations.en.draft, markdown: "Draft only" },
  });
  const history = () =>
    db.select().from(blogTables.blogsHistory).orderBy(blogTables.blogsHistory.id);
  const before = await history();
  assert.ok(before.some((row) => row.payload.shared.categoryIds.includes(source.id)));
  await categories.deleteCategory("staff", source.id, source.version, target.id);

  const publicIds = new Set([parent.id, target.id]);
  const replaced = await productClient.get(product.id);
  assert.deepEqual(new Set(replaced.categoryIds), publicIds);
  assert.equal(replaced.categoryIds.length, 2);
  assert.ok(replaced.version > publishedProduct.version);
  assert.deepEqual(new Set((await catalog.publicCategories()).map((row) => row.id)), publicIds);
  const [entry] = await db.select().from(time.timeEntries);
  assert.deepEqual(entry, {
    id: "entry",
    employeeId: "staff",
    projectId: "project",
    start: 120000,
    end: 180000,
    categoryId: target.id,
    taskName: "Review",
    billable: true,
  });
  const updated = await editor.get(article.id);
  assert.deepEqual(
    new Set(updated.translations.en.shared.categoryIds),
    new Set([...publicIds, privateCategory.id]),
  );
  assert.equal(updated.translations.en.draft.markdown, "Draft only");
  const published = await blogs.getPublished("en", article.id);
  assert.deepEqual(new Set(published.shared.categoryIds), publicIds);
  assert.equal(published.markdown, "Published text");
  assert.deepEqual(new Set((await blogs.publicCategories("en")).map((row) => row.id)), publicIds);
  assert.deepEqual(await blogs.publicCategories("fr"), []);
  assert.deepEqual(await history(), before);

  const destination = await categories.saveCategory("staff", category("Collections"));
  const untranslated = await categories.saveCategory("staff", {
    ...category("Sans anglais"),
    nameLocale: "fr",
    translations: {},
  });
  const otherChild = await categories.saveCategory("staff", category("Digital", parent.id));
  const both = await productClient.create({
    name: "Both",
    categoryIds: [target.id, otherChild.id],
  });
  const parentOnly = await productClient.create({ name: "Parent only", categoryIds: [parent.id] });
  await assert.rejects(
    categories.moveCategory("staff", { source: target, target: untranslated, placement: "inside" }),
    /CATEGORY_PARENT_TRANSLATION_REQUIRED/,
  );
  assert.deepEqual(await productClient.get(product.id), replaced);
  assert.equal(
    (await categories.categories("staff")).find((row) => row.id === target.id).parentId,
    parent.id,
  );

  const moved = await categories.moveCategory("staff", {
    source: target,
    target: destination,
    placement: "inside",
  });
  const movedIds = new Set([destination.id, target.id]);
  assert.equal(moved.id, target.id);
  assert.equal(moved.parentId, destination.id);
  assert.deepEqual(new Set((await productClient.get(product.id)).categoryIds), movedIds);
  assert.deepEqual(
    new Set((await productClient.get(both.id)).categoryIds),
    new Set([...movedIds, otherChild.id, parent.id]),
  );
  assert.deepEqual(await productClient.get(parentOnly.id), parentOnly);
  assert.deepEqual(
    new Set((await editor.get(article.id)).translations.en.shared.categoryIds),
    new Set([...movedIds, privateCategory.id]),
  );
  const movedPublication = await blogs.getPublished("en", article.id);
  assert.deepEqual(new Set(movedPublication.shared.categoryIds), movedIds);
  assert.equal(movedPublication.markdown, published.markdown);
  assert.deepEqual((await db.select().from(time.timeEntries))[0], entry);
  assert.deepEqual(await history(), before);

  await categories.saveCategory("staff", { ...moved, parentId: parent.id }, moved);
  assert.deepEqual(new Set((await productClient.get(product.id)).categoryIds), publicIds);
  assert.deepEqual(
    new Set((await blogs.getPublished("en", article.id)).shared.categoryIds),
    publicIds,
  );
});

await test("staff control the shared catalog and stale versions cannot replace an assigned category", async (t) => {
  const { db, service } = await fixture(t);
  const categories = service();
  const source = await categories.saveCategory("staff", category("Editorial"));
  const replacement = await categories.saveCategory("staff", category("Publishing"));
  await db.insert(references).values({ categoryId: source.id, label: "Original" });
  await assert.rejects(categories.categories("visitor"), /FORBIDDEN/);
  await assert.rejects(categories.saveCategory("visitor", category("Visitor")), /FORBIDDEN/);
  await assert.rejects(
    categories.deleteCategory("visitor", source.id, source.version, replacement.id),
    /FORBIDDEN/,
  );
  await assert.rejects(
    categories.saveCategory("staff", category("EDITORIAL")),
    /CATEGORY_NAME_TAKEN/,
  );
  for (const current of [null, false, 0, "", { id: source.id, version: 0 }])
    await assert.rejects(
      categories.saveCategory("staff", category("Malformed"), current),
      /INVALID/,
    );
  for (const [id, version, target] of [
    ["bad-id", 1],
    [source.id, 0],
    [source.id, "1"],
    [source.id, 1, null],
    [source.id, 1, "bad-id"],
  ])
    await assert.rejects(categories.deleteCategory("staff", id, version, target), /INVALID/);
  const renamed = await categories.saveCategory("staff", category("Writing"), source);
  await assert.rejects(
    categories.deleteCategory("staff", source.id, source.version, replacement.id),
    /CONFLICT/,
  );
  await assert.rejects(
    categories.deleteCategory("staff", source.id, renamed.version),
    /CATEGORY_IN_USE/,
  );
  await categories.deleteCategory("staff", source.id, renamed.version, replacement.id);
  assert.deepEqual(
    (await categories.categories("staff")).map((row) => row.id),
    [replacement.id],
  );
  const [record] = await db.select().from(references);
  assert.equal(record.categoryId, replacement.id);
  assert.equal(record.label, "Original");
});

await test("queued category changes recheck staff membership after acquiring the lock", async (t) => {
  const { db, service } = await fixture(t);
  const original = await service().saveCategory("staff", category("Original"));
  let staff = true;
  let writes = 0;
  const queued = Promise.withResolvers();
  const endpoint = createCategoryService({
    db: {
      transaction(action) {
        const result = db.transaction(action);
        if (++writes === 2) queued.resolve();
        return result;
      },
    },
    isStaff: async () => staff,
    adapters: [],
  });

  const pending = [];
  await db.transaction(async (tx) => {
    await lockSharedCategories(tx);
    pending.push(
      assert.rejects(endpoint.saveCategory("staff", category("Queued")), /FORBIDDEN/),
      assert.rejects(endpoint.deleteCategory("staff", original.id, original.version), /FORBIDDEN/),
    );
    await queued.promise;
    staff = false;
  });
  await Promise.all(pending);
  assert.deepEqual(await service().categories("staff"), [original]);
});

await test("replacement moves children with distinct sibling names and rolls back every consumer on failure", async (t) => {
  const { db, adapter, service } = await fixture(t);
  const categories = service();
  const source = await categories.saveCategory("staff", category("Old"));
  const destination = await categories.saveCategory("staff", category("New"));
  const child = await categories.saveCategory("staff", category("Review", source.id));
  await categories.saveCategory("staff", category("review", destination.id));
  await categories.saveCategory("staff", category("Review-1", destination.id));
  await db.insert(references).values({ categoryId: source.id, label: "Original" });
  for (const invalid of [source.id, child.id])
    await assert.rejects(categories.deleteCategory("staff", source.id, source.version, invalid));

  const failing = service([
    adapter,
    {
      key: "failing-fixture",
      inUse: async () => true,
      replace: async () => {
        throw new Error("consumer failure");
      },
    },
  ]);
  await assert.rejects(
    failing.deleteCategory("staff", source.id, source.version, destination.id),
    /consumer failure/,
  );
  const before = await categories.categories("staff");
  assert.equal(before.find((row) => row.id === child.id).parentId, source.id);
  assert.equal((await db.select().from(references))[0].categoryId, source.id);
  await categories.deleteCategory("staff", source.id, source.version, destination.id);
  const moved = (await categories.categories("staff")).find((row) => row.id === child.id);
  assert.equal(moved.parentId, destination.id);
  assert.equal(moved.name, "Review-2");
  assert.deepEqual(moved.translations, child.translations);
  assert.ok(moved.version > child.version);
});

await test("an omitted consumer prevents partial deletion until its usage adapter is available", async (t) => {
  const { db, adapter, service } = await fixture(t);
  await db.transaction((tx) => lockSharedCategories(tx, adapter.key));
  const categories = service();
  const original = await categories.saveCategory("staff", category("Old"));
  const replacement = await categories.saveCategory("staff", category("New"));
  await assert.rejects(
    service([]).deleteCategory("staff", original.id, original.version, replacement.id),
  );
  assert.ok((await categories.categories("staff")).some((row) => row.id === original.id));
  await categories.deleteCategory("staff", original.id, original.version, replacement.id);
  assert.deepEqual(
    (await categories.categories("staff")).map((row) => row.id),
    [replacement.id],
  );
});

await test("imports keep distinct records, map child parents and safely replay after ID and sibling-name collisions", async (t) => {
  const { db, service } = await fixture(t);
  const categories = service();
  const existing = await categories.saveCategory("staff", category("Topics"));
  await categories.saveCategory("staff", category("TOPICS-1"));
  const parent = { ...category("topics"), id: existing.id, version: 2 };
  const child = { ...category("Design", parent.id), id: randomUUID(), version: 7 };
  const input = [child, parent];
  const [legacy] = await db
    .insert(references)
    .values({ categoryId: parent.id, label: "Legacy" })
    .returning();
  const importTree = (remap) =>
    db.transaction((tx) => importCategoryTree(tx, "products", input, remap));
  const remap = async (tx, changed) => {
    assert.deepEqual([...changed.keys()], [parent.id]);
    await tx
      .update(references)
      .set({ categoryId: changed.get(parent.id) })
      .where(eq(references.categoryId, parent.id));
  };
  await assert.rejects(
    importTree(async (tx, changed) => {
      await remap(tx, changed);
      throw new Error("adoption interrupted");
    }),
    /adoption interrupted/,
  );
  assert.equal((await db.select().from(categoryImports)).length, 0);
  assert.equal((await categories.categories("staff")).length, 2);
  assert.deepEqual(await db.select().from(references), [legacy]);

  const ids = await importTree(remap);
  assert.notEqual(ids.get(parent.id), existing.id);
  assert.equal((await db.select().from(references))[0].categoryId, ids.get(parent.id));
  assert.equal(ids.get(child.id), child.id);
  const imported = await categories.categories("staff");
  assert.equal(imported.find((row) => row.id === ids.get(parent.id)).name, "topics-2");
  const importedChild = imported.find((row) => row.id === ids.get(child.id));
  assert.equal(importedChild.parentId, ids.get(parent.id));
  assert.deepEqual(importedChild.translations, child.translations);
  const [native] = await db
    .insert(references)
    .values({ categoryId: existing.id, label: "Native" })
    .returning();
  assert.deepEqual(
    await importTree(() => assert.fail("a completed import cannot remap new assignments")),
    ids,
  );
  assert.deepEqual(await db.select().from(references).where(eq(references.id, native.id)), [
    native,
  ]);
  assert.deepEqual(await categories.categories("staff"), imported);
  assert.equal((await db.select().from(categoryImports)).length, 2);

  const anotherSource = await db.transaction((tx) => importCategoryTree(tx, "time", [parent]));
  assert.notEqual(anotherSource.get(parent.id), ids.get(parent.id));
  assert.equal(
    (await categories.categories("staff")).find((row) => row.id === anotherSource.get(parent.id))
      .name,
    "topics-3",
  );
  assert.deepEqual(await importTree(), ids);
});

await test("category moves preserve sibling order and category identity across reads", async (t) => {
  const { db, service } = await fixture(t);
  const categories = service();
  const source = await categories.saveCategory("staff", category("Alpha"));
  const destination = await categories.saveCategory("staff", category("Zulu"));
  const child = await categories.saveCategory("staff", category("Child", source.id));
  const sibling = await categories.saveCategory("staff", category("Sibling", destination.id));
  const order = { source: destination, target: source, placement: "before" };
  await assert.rejects(categories.moveCategory("guest", order), /FORBIDDEN/);
  await categories.moveCategory("staff", order);
  const move = { source: child, target: destination, placement: "inside" };
  const moved = await categories.moveCategory("staff", move);
  assert.equal(moved.id, child.id);
  assert.equal(moved.parentId, destination.id);
  assert.equal(moved.version, child.version + 1);
  await assert.rejects(categories.moveCategory("staff", move), /CONFLICT/);
  const tree = await service().categories("staff");
  assert.deepEqual(
    tree.filter((row) => !row.parentId).map((row) => row.id),
    [destination.id, source.id],
  );
  assert.deepEqual(
    tree.filter((row) => row.parentId === destination.id).map((row) => row.id),
    [sibling.id, child.id],
  );

  await db.insert(references).values({ categoryId: child.id, label: "Used" });
  await assert.rejects(
    categories.moveCategory("staff", { source: moved, target: source, placement: "inside" }),
    /CATEGORY_IN_USE/,
  );
  assert.deepEqual(await categories.categories("staff"), tree);
});
