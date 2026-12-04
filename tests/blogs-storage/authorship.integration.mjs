import assert from "node:assert/strict";

import "../drive-storage/register.mjs";
import { randomUUID } from "node:crypto";
import test from "node:test";

import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import { initializeStorage } from "../persistence/migrations.mjs";

const { createBlogsStorage } =
  await import("../../registry/components/plugins/blogs/server/storage.server.ts");
const { canAccessBlog } = await import("../../registry/components/plugins/blogs/permissions.ts");
const { emptyContent } = await import("../../registry/components/plugins/blogs/utils.ts");

void test("trusted authors, collaborative drafts, deleted signatures and language snapshots", async () => {
  const fixture = "postgres://blogs_test:local_blogs_test_only@127.0.0.1:55440/blogs_test";
  const override = process.env.BLOGS_AUTHOR_TEST_DATABASE_URL;
  const target = new URL(override ?? fixture);
  if (override) {
    assert.ok(
      ["127.0.0.1", "localhost"].includes(target.hostname) && target.pathname.endsWith("_e2e"),
    );
  }
  const schema = `authors_${randomUUID().replaceAll("-", "")}`;
  const root = postgres(target.href, { max: 1, onnotice: () => {} });
  const pool = postgres(target.href, {
    max: 4,
    connection: { search_path: schema },
    onnotice: () => {},
  });
  try {
    await root`create schema ${root(schema)}`;
    const accounts = new Map([
      ["author", "Original author"],
      ["colleague", "Draft editor"],
      ["admin", "Administrator"],
    ]);
    await initializeStorage(pool, ["blogs"]);
    let restrictedId;
    const storage = createBlogsStorage({
      db: drizzle({ client: pool }),
      keyPrefix: "author-tests/blogs/",
      locales: ["en", "fr"],
      resolveAuthorNames: async (ids) =>
        ids.flatMap((id) => (accounts.has(id) ? [{ id, name: accounts.get(id) }] : [])),
      resolveEditor: async (id) => ({ id, name: accounts.get(id) }),
      resolveAuthor: async (_, id) =>
        accounts.has(id) ? { id, name: accounts.get(id), privateNote: "not-public" } : null,
      authorize: async (id, permission, articleId) => {
        if (id === "article-only")
          return permission === "read" && !!articleId && articleId === restrictedId;
        if (id === "restricted")
          return permission === "read" && (!articleId || articleId === restrictedId);
        const [row] = articleId
          ? await pool`select document from blogs_article where id=${articleId}`
          : [];
        return canAccessBlog(
          accounts.has(id) ? { id, admin: id === "admin" } : null,
          permission,
          row?.document.shared.author?.id,
        );
      },
    });
    const author = storage.client("author"),
      colleague = storage.client("colleague"),
      admin = storage.client("admin");
    const request = () => ({ requestId: randomUUID() });
    const mutation = (article, locale = "en") => ({
      id: article.id,
      version: article.version,
      locale,
      ...request(),
    });
    const save = (
      client,
      article,
      shared = article.shared,
      locale = "en",
      markdown = "A saved draft.",
    ) =>
      client.save({
        ...mutation(article, locale),
        shared,
        content: {
          ...emptyContent,
          title: "Article",
          slug: `article-${locale}`,
          markdown,
        },
      });
    let article = await author.create({ ...request(), title: "Article", locale: "en" });
    article = await save(author, article);
    assert.equal(await storage.getPublished("en", article.id), null);
    const category = await admin.saveCategory({
      ...request(),
      parentId: null,
      translations: { en: { name: "Ideas", slug: "ideas" }, fr: { name: "Idées", slug: "idees" } },
    });
    article = await save(author, article, { ...article.shared, categoryIds: [category.id] });
    const query = { locale: "en", pageSize: 1, search: "Article", categoryId: category.id };
    for (const actor of [undefined, "guest", "restricted"]) {
      const page = await storage.listPagePosts(query, actor);
      assert.equal(page.total, 0);
      assert.deepEqual(page.categoryCounts, {});
      assert.equal(await storage.getPagePost("en", article.id, actor), null);
      assert.equal(await storage.getPagePost("en", "article-en", actor), null);
    }
    restrictedId = article.id;
    assert.equal((await storage.listPagePosts(query, "article-only")).total, 0);
    assert.equal((await storage.getPagePost("en", article.id, "article-only")).publishedAt, null);
    const page = await storage.listPagePosts(query, "restricted");
    assert.equal(page.total, 1);
    assert.equal(page.categoryCounts[category.id], 1);
    assert.equal(page.items[0].publishedAt, null);
    assert.equal("markdown" in page.items[0], false);
    for (const identifier of [article.id, "article-en"]) {
      const post = await storage.getPagePost("en", identifier, "restricted");
      assert.equal(post.markdown, "A saved draft.");
      assert.equal(post.publishedAt, null);
      assert.equal(await storage.getPagePost("fr", identifier, "restricted"), null);
    }
    article = await author.publish(mutation(article));
    assert.equal(await storage.getPublished("fr", article.id), null);
    article = await save(author, article, article.shared, "fr");
    article = await author.publish(mutation(article, "fr"));
    for (const language of ["en", "fr"]) {
      const post = await storage.getPublished(language, article.id.toUpperCase());
      assert.equal(post.slug, `article-${language}`);
      assert.deepEqual(await storage.getPublished(language, post.slug), post);
    }
    const other = await author.create({ ...request(), title: "Another article", locale: "en" });
    const firstPage = { locale: "en", pageSize: 1 };
    assert.equal((await storage.listPagePosts(firstPage, "restricted")).total, 1);
    const mixed = await storage.listPagePosts(firstPage, "colleague");
    assert.equal(mixed.total, 2);
    assert.equal(mixed.items[0].id, article.id);
    assert.equal(
      (await storage.listPagePosts({ ...firstPage, page: 2 }, "colleague")).items[0].id,
      other.id,
    );
    await author.delete({ ...request(), id: other.id, version: other.version });
    assert.equal((await colleague.list({ locale: "en" })).total, 1);
    article = await save(
      colleague,
      article,
      {
        ...article.shared,
        author: { id: "author", name: "Forged name" },
      },
      "en",
      "A colleague's correction.",
    );
    assert.deepEqual(
      await storage.getPagePost("en", article.id, "colleague"),
      await storage.getPublished("en", article.id),
    );
    assert.deepEqual(
      await storage.listPagePosts(query, "colleague"),
      await storage.listPublished(query),
    );
    assert.equal(article.shared.author.name, "Original author");
    assert.deepEqual(Object.keys(article.shared.author).sort(), ["id", "name"]);
    assert.equal(article.editor.id, "colleague");
    await assert.rejects(
      colleague.publish(mutation(article)),
      (error) => error.code === "FORBIDDEN",
    );
    await assert.rejects(
      save(colleague, article, {
        ...article.shared,
        author: { id: "colleague", name: "Takeover" },
      }),
      (error) => error.code === "FORBIDDEN",
    );
    article = await author.publish(mutation(article));
    assert.ok(
      (await colleague.list({ locale: "en" })).items[0].translations.every(
        (translation) => translation.status === "published",
      ),
    );
    const [beforeRename] = await pool`select document from blogs_article where id=${article.id}`;
    accounts.set("author", "Renamed author");
    for (const locale of ["en", "fr"]) {
      assert.equal(
        (await storage.getPublished(locale, `article-${locale}`)).shared.author.name,
        "Renamed author",
      );
      assert.equal(
        (await storage.listPublished({ locale })).items[0].shared.author.name,
        "Renamed author",
      );
    }
    assert.equal((await colleague.get(article.id)).shared.author.name, "Renamed author");
    const renamedList = (await colleague.list({ locale: "en" })).items[0];
    assert.equal(renamedList.author.name, "Renamed author");
    assert.ok(renamedList.translations.every((translation) => translation.status === "published"));
    const [afterRename] = await pool`select document from blogs_article where id=${article.id}`;
    assert.deepEqual(afterRename.document, beforeRename.document);
    article = await author.publish(mutation(article));
    assert.equal(article.translations.en.published.shared.author.name, "Renamed author");
    assert.equal(article.translations.fr.published.shared.author.name, "Renamed author");
    await assert.rejects(
      save(admin, article, { ...article.shared, author: { id: "missing", name: "Unknown" } }),
      (error) => error.code === "NOT_FOUND",
    );
    accounts.set("author", "Final name before departure");
    const [beforeDeparture] = await pool`select document from blogs_article where id=${article.id}`;
    await assert.rejects(
      drizzle({ client: pool }).transaction(async (tx) => {
        await storage.snapshotAuthorName(tx, {
          id: "author",
          name: accounts.get("author"),
          privateNote: "not-public",
        });
        throw new Error("Rollback departure");
      }),
      /Rollback departure/,
    );
    const [afterRollback] = await pool`select document from blogs_article where id=${article.id}`;
    assert.deepEqual(afterRollback.document, beforeDeparture.document);
    await drizzle({ client: pool }).transaction((tx) =>
      storage.snapshotAuthorName(tx, {
        id: "author",
        name: accounts.get("author"),
        privateNote: "not-public",
      }),
    );
    accounts.delete("author");
    const [retained] = await pool`select document from blogs_article where id=${article.id}`;
    assert.deepEqual(Object.keys(retained.document.shared.author).sort(), ["id", "name"]);
    assert.equal(JSON.stringify(retained.document).includes("not-public"), false);
    assert.equal(retained.document.version, beforeDeparture.document.version);
    assert.equal(retained.document.updatedAt, beforeDeparture.document.updatedAt);
    assert.deepEqual(retained.document.editor, beforeDeparture.document.editor);
    for (const locale of ["en", "fr"])
      assert.equal(
        (await storage.getPublished(locale, `article-${locale}`)).shared.author.name,
        "Final name before departure",
      );
    article = await save(colleague, article);
    assert.equal(article.shared.author.name, "Final name before departure");
    article = await admin.publish(mutation(article));
    article = await save(admin, article, {
      ...article.shared,
      author: { id: "colleague", name: "Ignored" },
    });
    assert.equal(article.shared.author.name, "Draft editor");
    assert.equal((await storage.getPublished("en", "article-en")).shared.author.id, "author");
    article = await colleague.publish(mutation(article));
    assert.equal(article.translations.en.published.shared.author.id, "colleague");
    const legacy = structuredClone(article);
    delete legacy.shared.author;
    for (const translation of Object.values(legacy.translations)) {
      delete translation.shared;
      delete translation.history;
      if (translation.published) delete translation.published.shared.author;
    }
    await pool`delete from blogs_history where article_id=${article.id}`;
    await pool`update blogs_article set document=${JSON.stringify(legacy)}::jsonb where id=${article.id}`;
    const legacySignature = (await storage.getPublished("en", "article-en")).editor;
    await assert.rejects(
      admin.publish(mutation(legacy)),
      (error) => error.code === "AUTHOR_REQUIRED",
    );
    article = await save(colleague, legacy);
    assert.equal(article.shared.author, undefined);
    assert.deepEqual((await storage.getPublished("en", "article-en")).editor, legacySignature);
    await assert.rejects(
      save(colleague, article, {
        ...article.shared,
        author: { id: "colleague", name: "Takeover" },
      }),
      (error) => error.code === "FORBIDDEN",
    );
    article = await save(admin, article);
    assert.equal(article.shared.author, undefined);
    await assert.rejects(
      admin.publish(mutation(article)),
      (error) => error.code === "AUTHOR_REQUIRED",
    );
    article = await save(admin, article, {
      ...article.shared,
      author: { id: "colleague", name: "Ignored" },
    });
    assert.equal(article.shared.author.name, "Draft editor");
    article = await colleague.publish(mutation(article));
    assert.equal((await storage.getPublished("en", "article-en")).shared.author.id, "colleague");
  } finally {
    await pool.end();
    await root`drop schema if exists ${root(schema)} cascade`;
    await root.end();
  }
});
