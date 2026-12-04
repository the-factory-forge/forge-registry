import "../drive-storage/register.mjs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

import { pgTable, text } from "drizzle-orm/pg-core";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import { createArticle } from "../../registry/components/plugins/blogs/model.ts";
import * as blogSchema from "../../registry/components/plugins/blogs/server/schema.ts";
import { importBlogCategories } from "../../registry/components/plugins/blogs/server/storage.server.ts";
import {
  importProductCategories,
  productCategoryAssignments,
  products,
} from "../../registry/components/plugins/products/server/index.ts";
import { createTimeTrackingSchema } from "../../registry/components/plugins/time-tracking/server/schema.ts";
import { importTimeCategories } from "../../registry/components/plugins/time-tracking/server/service.server.ts";
import {
  categoryImports,
  sharedCategories,
} from "../../registry/components/utils/category-schema.ts";
import { pluginLocks } from "../../registry/components/utils/database.ts";
import { generatedMigration } from "./migrations.mjs";

await test("category adoption remaps only the incoming plugin’s UUID collision, exactly once", async (t) => {
  const url =
    process.env.TEST_DATABASE_URL ??
    "postgres://drive_test:local_drive_test_only@127.0.0.1:55439/drive_test";
  const ns = "categories_" + randomUUID().replaceAll("-", "");
  const root = postgres(url, { max: 1, onnotice: () => {} });
  await root`create schema ${root(ns)}`;
  const pool = postgres(url, { connection: { search_path: ns }, onnotice: () => {} });
  const db = drizzle({ client: pool });
  t.after(async () => {
    await pool.end();
    await root`drop schema if exists ${root(ns)} cascade`;
    await root.end();
  });

  const user = pgTable("staff", { id: text().primaryKey() });
  const project = pgTable("project", { id: text().primaryKey() });
  const time = createTimeTrackingSchema(user, project);
  const { blogsCategories: _blogsAlias, ...blogs } = blogSchema;
  for (const stmt of await generatedMigration(
    {},
    {
      user,
      project,
      ...blogs,
      timeEntries: time.timeEntries,
      products,
      productCategoryAssignments,
      sharedCategories,
      categoryImports,
      pluginLocks,
    },
  )) {
    await pool.unsafe(stmt.replaceAll('"public".', ""));
  }
  const id = randomUUID();
  const original = { id, version: 1, parentId: null, name: "Services", translations: {} };
  await db.insert(sharedCategories).values(original);
  const [product] = await db.insert(products).values({ name: "Product" }).returning();
  await db.insert(productCategoryAssignments).values({ productId: product.id, categoryId: id });
  await db.insert(user).values({ id: "user" });
  await db.insert(project).values({ id: "project" });
  await db.insert(time.timeEntries).values({
    id: "entry",
    start: 1,
    end: 2,
    projectId: "project",
    employeeId: "user",
    categoryId: id,
  });
  const editor = { id: "user", name: "Editor" };
  const article = createArticle(randomUUID(), "Article", "fr", editor, new Date().toISOString());
  article.shared.categoryIds = [id];
  const lang = article.translations.fr;
  lang.shared = { ...article.shared };
  lang.published = { ...lang.draft, publishedAt: article.updatedAt, shared: { ...article.shared } };
  await db.insert(blogs.blogsArticles).values({
    id: article.id,
    document: article,
    version: 1,
    updatedAt: new Date(article.updatedAt),
  });
  const versionId = randomUUID();
  const header = {
    id: versionId,
    state: "publication",
    number: 1,
    locale: "fr",
    savedBy: editor,
    savedAt: article.updatedAt,
  };
  await db.insert(blogs.blogsHistory).values({
    id: versionId,
    articleId: article.id,
    locale: "fr",
    number: 1,
    header,
    payload: { content: lang.draft, shared: article.shared },
  });
  const legacyBlogCategory = {
    id,
    version: 1,
    parentId: null,
    translations: { fr: { name: "Services", slug: "services" } },
  };
  const adopt = () =>
    db.transaction(async (tx) => [
      (await importProductCategories(tx, [original])).get(id),
      (await importTimeCategories(tx, [original], time)).get(id),
      (await importBlogCategories(tx, [legacyBlogCategory], "en")).get(id),
    ]);
  const [productId, timeId, blogId] = await adopt();
  assert.equal(new Set([id, productId, timeId, blogId]).size, 4);
  assert.deepEqual((await db.select().from(sharedCategories)).map((c) => c.name).sort(), [
    "Services",
    "Services-1",
    "Services-2",
    "Services-3",
  ]);
  assert.deepEqual(
    (await db.select().from(productCategoryAssignments)).map((row) => row.categoryId),
    [productId],
  );
  assert.equal((await db.select().from(time.timeEntries))[0].categoryId, timeId);
  const migrated = (await db.select().from(blogs.blogsArticles))[0].document;
  assert.deepEqual(migrated.shared.categoryIds, [blogId]);
  assert.deepEqual(migrated.translations.fr.shared.categoryIds, [blogId]);
  assert.deepEqual(migrated.translations.fr.published.shared.categoryIds, [blogId]);
  const history = (await db.select().from(blogs.blogsHistory))[0];
  assert.deepEqual(history.header, header);
  assert.deepEqual(history.payload.shared.categoryIds, [blogId]);
  assert.deepEqual(history.payload.content, lang.draft);
  await db.insert(productCategoryAssignments).values({ productId: product.id, categoryId: id });
  assert.deepEqual(await adopt(), [productId, timeId, blogId]);
  assert.deepEqual(
    new Set((await db.select().from(productCategoryAssignments)).map((row) => row.categoryId)),
    new Set([id, productId]),
  );
});
