import assert from "node:assert/strict";

import "../drive-storage/register.mjs";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { promisify } from "node:util";

import {
  S3Client,
  CreateBucketCommand,
  DeleteBucketCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
} from "@aws-sdk/client-s3";
import { drizzle } from "drizzle-orm/libsql";

import { initializeStorage, sqliteFixture } from "../persistence/migrations.mjs";

const { createBlogsStorage } =
  await import("../../registry/components/plugins/blogs/server/storage.server.ts");
const { canAccessBlog } = await import("../../registry/components/plugins/blogs/permissions.ts");
const { emptyContent, slugify } = await import("../../registry/components/plugins/blogs/utils.ts");
const request = () => ({ requestId: randomUUID() });
const rejected = (promise, code) => assert.rejects(promise, (error) => error.code === code);
const image = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6f4sAAAAASUVORK5CYII=",
  "base64",
);

await test("blog creation validates and stores all submitted titles in one article", async (t) => {
  const pool = await sqliteFixture(t);
  await initializeStorage(pool);
  const client = createBlogsStorage({
    db: drizzle({ client: pool.client }),
    keyPrefix: "test/blogs/",
    locales: ["en", "fr"],
    authorize: async () => true,
    resolveEditor: async () => ({ id: "editor", name: "Editor" }),
  }).client(null);
  const input = {
    ...request(),
    title: "Hello",
    locale: "en",
    additionalTitles: { fr: " Bonjour " },
  };
  for (const additionalTitles of [{ fr: " " }, { de: "Hallo" }, { en: "Duplicate" }]) {
    await rejected(client.create({ ...input, additionalTitles }), "INVALID");
  }
  const article = await client.create(input);
  assert.equal((await client.create(input)).id, article.id);
  const saved = await client.get(article.id);
  assert.equal(saved.translations.en.draft.title, "Hello");
  assert.equal(saved.translations.fr.draft.title, "Bonjour");
  assert.equal(saved.version, 1);
});

await test("localized history uses transactional SQLite and private image references", async (t) => {
  const pool = await sqliteFixture(t);
  const db = drizzle({ client: pool.client });
  const s3 = new S3Client({
    endpoint: "http://127.0.0.1:19040",
    region: "us-east-1",
    forcePathStyle: true,
    credentials: { accessKeyId: "blogs_test", secretAccessKey: "local_blogs_test_only" },
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  const bucket = `history-${randomUUID()}`;
  const accounts = new Map([
    ["alice", { id: "alice", name: "Alice", admin: false }],
    ["bob", { id: "bob", name: "Bob", admin: false }],
    ["admin", { id: "admin", name: "Admin", admin: true }],
  ]);
  const options = {
    db,
    s3,
    bucket,
    keyPrefix: "history-test/blogs/",
    locales: ["en", "fr"],
    authorize: async (context, permission, id) => {
      const actor = accounts.get(context);
      const [row] = id ? await pool`select document from blogs_article where id=${id}` : [];
      return canAccessBlog(actor ?? null, permission, row?.document.shared.author?.id);
    },
    resolveEditor: async (context) => accounts.get(context),
    resolveAuthor: async (_, id) => accounts.get(id) ?? null,
    resolveAuthorNames: async (ids) =>
      ids.flatMap((id) => (accounts.has(id) ? [accounts.get(id)] : [])),
  };
  const storage = createBlogsStorage(options);
  const alice = storage.client("alice"),
    bob = storage.client("bob"),
    admin = storage.client("admin");
  const target = (
    article,
    versionId = article.translations.en.history.currentId,
    locale = "en",
  ) => ({ id: article.id, version: article.version, locale, versionId });
  const save = (client, article, title, { locale = "en", origin, shared, markdown = title } = {}) =>
    client.save({
      ...request(),
      id: article.id,
      version: article.version,
      locale,
      origin,
      shared: shared ?? article.translations[locale]?.shared ?? article.shared,
      content: {
        ...emptyContent,
        title,
        slug: `${slugify(title)}-${article.id.slice(0, 8)}`,
        markdown,
      },
    });
  const create = (title) => alice.create({ ...request(), title, locale: "en" });
  const publish = (client, article, locale = "en") =>
    client.publish({ ...request(), id: article.id, version: article.version, locale });
  const headers = (client, article, locale = "en") =>
    client.history.list({ id: article.id, locale });
  const snapshot = (client, article, versionId, locale = "en") =>
    client.history.get({ id: article.id, locale, versionId });
  const upload = (article) =>
    storage.upload("alice", {
      ...request(),
      id: article.id,
      name: "illustration.png",
      contentType: "image/png",
      bytes: image,
    });

  try {
    await initializeStorage(pool);
    await s3.send(new CreateBucketCommand({ Bucket: bucket }));

    await t.test(
      "Drive library opens in blogs, finds other authorized images and protects every retained cover",
      async () => {
        const { createDriveStorage } =
          await import("../../registry/components/plugins/drive/server/index.ts");
        const { createBlogsDriveLibrary } =
          await import("../../registry/components/connectors/blogs-drive/server/index.ts");
        const { ensureBlogsDriveHome, createBlogsDriveMedia } =
          await import("../../registry/components/connectors/blogs-drive/index.ts");
        const site = { type: "workspace", id: "site" },
          privateScope = { type: "project", id: "private" };
        const spaces = [site, privateScope].map((scope) => ({
          scope,
          name: scope.id,
          capabilities: {
            upload: true,
            download: true,
            rename: true,
            delete: true,
            createFolder: true,
          },
        }));
        const resolveScope = async (actor, scope) =>
          spaces.find(
            (s) =>
              s.scope.type === scope.type &&
              s.scope.id === scope.id &&
              (actor === "admin" || scope.id === "site"),
          ) ?? null;
        const drive = createDriveStorage({
          db,
          s3,
          bucket,
          keyPrefix: "history-test/drive/",
          trash: {},
          resolveScope,
          listScopes: async () => ({ items: spaces }),
          canDelete: (_ctx, _scope, ids, tx) => linked.releaseLinkedImages(tx, ids),
        });
        const provider = createBlogsDriveLibrary({ db, drive, resolveScope, maxBytes: 100000 });
        const linked = createBlogsStorage({ ...options, linkedImages: provider.linkedImages });
        const adminDrive = drive.client("admin");
        const [home, otherHome] = await Promise.all([
          ensureBlogsDriveHome(adminDrive, site),
          ensureBlogsDriveHome(adminDrive, site),
        ]);
        assert.deepEqual(home, otherHome);
        const article = await create("Drive covers"),
          adminBlogs = linked.client("admin");
        const inputFile = new File([image], "cover.png", { type: "image/png" });
        let failLink = true;
        const covers = createBlogsDriveMedia({
          client: adminDrive,
          home,
          maxBytes: 100000,
          searchImages: (q) => provider.searchImages("admin", q),
          attach: (q) => {
            if (failLink) {
              failLink = false;
              return Promise.reject(new Error("Lost connection"));
            }
            return linked.attachImage("admin", q);
          },
          transfer: async (ticket, file) => {
            const result = await fetch(ticket.url, {
              method: "PUT",
              headers: ticket.headers,
              body: file,
            });
            assert.equal(result.ok, true);
          },
        });
        const upload = { id: article.id, file: inputFile, ...request() };
        await assert.rejects(covers.upload(upload), /Lost connection/);
        const attached = await covers.upload({ ...upload, ...request() });
        assert.equal((await covers.upload(upload)).id, attached.id);
        const location = await adminDrive.listEntries({ scope: site, parentId: home.folderId });
        assert.equal(location.items.length, 1);
        const uploadedAt = location.items[0].uploadedAt;
        assert.ok(Number.isFinite(Date.parse(uploadedAt)));
        const search = await covers.library.list({
          path: [],
          search: "cover",
          signal: AbortSignal.timeout(5000),
        });
        assert.equal(search.items[0].uploadedAt, uploadedAt);
        const downloadInput = { scope: site, entryId: location.items[0].id };
        const preview = await adminDrive.getDownload({ ...downloadInput, preview: true });
        const previewResponse = await fetch(preview.url);
        assert.equal(previewResponse.headers.get("content-type"), "image/png");
        assert.equal(previewResponse.headers.get("content-disposition"), "inline");
        assert.deepEqual(Buffer.from(await previewResponse.arrayBuffer()), image);
        const download = await adminDrive.getDownload(downloadInput);
        assert.equal(
          new URL(download.url).searchParams.get("response-content-type"),
          "application/octet-stream",
        );
        const privateFile = await adminDrive.prepareUpload({
          scope: privateScope,
          parentId: null,
          ...request(),
          name: "private-cover.png",
          size: image.length,
          contentType: "image/png",
        });
        assert.equal(
          (
            await fetch(privateFile.url, {
              method: "PUT",
              headers: privateFile.headers,
              body: image,
            })
          ).ok,
          true,
        );
        await adminDrive.completeUpload({ scope: privateScope, uploadId: privateFile.id });
        assert.equal((await provider.searchImages("alice", { search: "cover" })).items.length, 1);
        assert.equal((await provider.searchImages("admin", { search: "cover" })).items.length, 2);
        await rejected(
          drive.client("alice").getDownload({
            scope: privateScope,
            entryId: privateFile.entryId,
            preview: true,
          }),
          "NOT_FOUND",
        );
        await rejected(
          linked.attachImage("alice", {
            id: article.id,
            entryId: privateFile.entryId,
            ...request(),
          }),
          "FORBIDDEN",
        );
        await rejected(linked.readImage(attached.id), "NOT_FOUND");
        assert.deepEqual(Buffer.from((await linked.readImage(attached.id, "admin")).bytes), image);
        let draft = await save(adminBlogs, article, "Drive cover", {
          shared: { ...article.shared, thumbnailId: attached.id },
        });
        const folderDelete = async (action) => {
          const selection = { scope: site, entryId: home.folderId };
          const { token } = await adminDrive.previewDelete(selection);
          return adminDrive[action]({ ...selection, token });
        };
        await rejected(folderDelete("trashEntry"), "CONFLICT");
        draft = await publish(adminBlogs, draft);
        assert.deepEqual(Buffer.from((await linked.readImage(attached.id)).bytes), image);
        draft = await save(adminBlogs, draft, "Detached cover", {
          shared: { ...draft.shared, thumbnailId: null },
        });
        draft = await publish(adminBlogs, draft);
        await rejected(linked.readImage(attached.id), "NOT_FOUND");
        await rejected(folderDelete("deleteEntry"), "CONFLICT");
        await adminBlogs.delete({ id: draft.id, version: draft.version, ...request() });
        await folderDelete("trashEntry");
        await rejected(linked.readImage(attached.id, "admin"), "NOT_FOUND");
        const competing = await create("Concurrent cover");
        const chosen = await linked.attachImage("admin", {
          id: competing.id,
          entryId: privateFile.entryId.toUpperCase(),
          ...request(),
        });
        const selection = { scope: privateScope, entryId: privateFile.entryId };
        const { token } = await adminDrive.previewDelete(selection);
        const [saved, trashed] = await Promise.allSettled([
          save(adminBlogs, competing, "Racing cover", {
            shared: { ...competing.shared, thumbnailId: chosen.id },
          }),
          adminDrive.trashEntry({ ...selection, token }),
        ]);
        assert.notEqual(saved.status, trashed.status);
        if (saved.status === "fulfilled")
          assert.deepEqual(Buffer.from((await linked.readImage(chosen.id, "admin")).bytes), image);
        else await rejected(linked.readImage(chosen.id, "admin"), "NOT_FOUND");
      },
    );

    await t.test("saves persist complete snapshots and suppress unchanged inputs", async () => {
      let article = await create("Persistence");
      article = await save(alice, article, "First", { markdown: "Private historical paragraph" });
      const original = await snapshot(alice, article, article.translations.en.history.currentId);
      const savedVersion = article.version;
      article = await save(bob, article, "First", { markdown: "Private historical paragraph" });
      assert.equal(article.version, savedVersion);
      assert.equal(article.editor.id, "alice");
      article = await publish(alice, article);
      article = await save(alice, article, "Latest");
      article = await publish(alice, article);
      const list = await headers(bob, article);
      assert.equal(list.length, 2);
      assert.ok(list.every((header) => !("content" in header) && !("shared" in header)));
      assert.equal(
        (await snapshot(bob, article, original.id)).content.markdown,
        original.content.markdown,
      );
      assert.ok(!JSON.stringify(await alice.get(article.id)).includes(original.content.markdown));
      assert.ok(
        !JSON.stringify(await alice.list({ locale: "en" })).includes(original.content.markdown),
      );
      assert.ok(
        !JSON.stringify(
          await storage.getPublished("en", article.translations.en.published.slug),
        ).includes(original.content.markdown),
      );
      const [journal] =
        await pool`select result from blogs_mutation where result->>'id'=${article.id} order by id limit 1`;
      assert.deepEqual(journal.result, { id: article.id });
    });

    await t.test(
      "one draft replaces prior rows and retains separate language counters",
      async () => {
        let article = await save(alice, await create("Retention"), "Source");
        article = await publish(alice, article);
        const sourceId = article.translations.en.history.publishedId;
        for (let index = 0; index < 9; index++)
          article = await save(alice, article, `Path ${index}`, {
            origin: { versionId: sourceId, repriseId: randomUUID() },
          });
        const english = await headers(alice, article);
        assert.equal(english.filter((header) => header.state === "draft").length, 1);
        assert.equal(
          new Set(
            english.filter((header) => header.state === "draft").map((header) => header.repriseId),
          ).size,
          1,
        );
        assert.equal(
          english.some((header) => header.number === 2),
          false,
        );
        article = await save(alice, article, "French draft", { locale: "fr" });
        assert.equal(article.translations.fr.history.lastNumber, 1);
        assert.equal((await headers(alice, article)).length, 2);
        assert.equal((await headers(alice, article, "fr")).length, 1);
        const [stored] =
          await pool`select count(*) as count from blogs_history where article_id=${article.id} and locale='en'`;
        assert.equal(stored.count, 2);
      },
    );

    await t.test(
      "normal publication caps publications without duplicating content identities",
      async () => {
        let article = await create("Publication cap");
        for (let index = 0; index < 6; index++) {
          article = await save(alice, article, `Published ${index}`);
          const id = article.translations.en.history.currentId;
          article = await publish(alice, article);
          assert.equal(article.translations.en.history.publishedId, id);
        }
        const retained = await headers(alice, article);
        assert.equal(retained.length, 5);
        assert.ok(retained.every((header) => header.state === "publication"));
        assert.ok(!retained.some((header) => header.number === 1));
      },
    );

    await t.test(
      "historical resumption preserves successors and publication requires a current plan",
      async () => {
        let article = await save(alice, await create("Return"), "Before");
        article = await publish(alice, article);
        const source = article.translations.en.history.publishedId;
        article = await save(alice, article, "After");
        article = await publish(alice, article);
        const later = article.translations.en.history.publishedId;
        article = await save(alice, article, "Reworked before", {
          origin: { versionId: source, repriseId: randomUUID() },
        });
        await rejected(alice.history.plan(target(article, source)), "INVALID");
        const pending = await headers(alice, article);
        const plan = await alice.history.plan(target(article));
        assert.deepEqual(await headers(alice, article), pending);
        assert.deepEqual(
          plan.discarded.map((header) => header.id),
          [],
        );
        assert.equal(
          (await storage.getPublished("en", article.translations.en.published.slug)).title,
          "After",
        );
        const stale = {
          ...target(article),
          ...request(),
          token: plan.token,
          omitMissingImages: false,
        };
        article = await save(alice, article, "Changed while confirming");
        const beforeFailure = await headers(alice, article);
        await rejected(alice.history.publish(stale), "CONFLICT");
        assert.deepEqual(await headers(alice, article), beforeFailure);
        const refreshed = await alice.history.plan(target(article));
        const input = {
          ...target(article),
          ...request(),
          token: refreshed.token,
          omitMissingImages: false,
        };
        article = await alice.history.publish(input);
        const after = await headers(alice, article);
        const replay = await alice.history.publish(input);
        assert.equal(replay.version, article.version);
        assert.deepEqual(await headers(alice, article), after);
        assert.ok(after.some((header) => header.id === later));
        assert.equal(article.translations.en.published.title, "Changed while confirming");
        assert.equal(article.translations.en.history.lastNumber, 4);
      },
    );

    for (const historical of [false, true]) {
      await t.test(
        `${historical ? "historical" : "ordinary"} publication rolls back history and projections, then retries once`,
        async () => {
          let article = await save(alice, await create("Rollback"), "Original");
          article = await publish(alice, article);
          const original = article.translations.en.history.publishedId;
          for (let index = 1; index < 5; index++) {
            article = await save(alice, article, `Successor ${index}`);
            article = await publish(alice, article);
          }
          article = historical
            ? await save(alice, article, "Original", { origin: { versionId: original } })
            : await save(alice, article, "Next publication");
          const before = await alice.get(article.id);
          const retained = await headers(alice, article);
          const live = await storage.getPublished("en", before.translations.en.published.slug);
          const plan = historical ? await alice.history.plan(target(article)) : null;
          const input = {
            id: article.id,
            version: article.version,
            locale: "en",
            ...request(),
          };
          const commit = plan
            ? () =>
                alice.history.publish({
                  ...input,
                  versionId: before.translations.en.history.currentId,
                  token: plan.token,
                  omitMissingImages: false,
                })
            : () => alice.publish(input);
          // Fail after the article, history and projections have all been written.
          await pool.client.execute(
            `create trigger fail_publication_commit before insert on blogs_mutation for each row when (new.id='${input.requestId}') begin select raise(abort, 'forced transaction rollback'); end`,
          );
          try {
            await rejected(commit(), "STORAGE");
          } finally {
            await pool.client.execute("drop trigger fail_publication_commit");
          }
          assert.deepEqual(await alice.get(article.id), before);
          assert.deepEqual(await headers(alice, article), retained);
          assert.deepEqual(await storage.getPublished("en", live.slug), live);
          const published = await commit();
          const after = await headers(alice, article);
          assert.equal(after.length, 5);
          assert.equal(
            (await storage.getPublished("en", published.translations.en.published.slug)).revisionId,
            before.translations.en.history.currentId,
          );
          assert.deepEqual(await commit(), published);
          assert.deepEqual(await headers(alice, article), after);
        },
      );
    }

    await t.test(
      "staff inspect history but current ownership controls restore and deletion",
      async () => {
        let article = await save(alice, await create("Ownership"), "Alice signature");
        article = await publish(alice, article);
        const original = article.translations.en.history.publishedId;
        assert.equal((await headers(bob, article)).length, 1);
        await rejected(bob.history.plan(target(article)), "FORBIDDEN");
        await rejected(bob.history.delete({ ...target(article), ...request() }), "FORBIDDEN");
        await rejected(
          save(bob, article, "Forbidden resume", {
            origin: { versionId: original, repriseId: randomUUID() },
          }),
          "FORBIDDEN",
        );
        article = await save(admin, article, "Bob signature", {
          shared: {
            ...article.translations.en.shared,
            author: { id: "bob", name: "Untrusted browser name" },
          },
        });
        assert.equal(article.shared.author.id, "bob");
        assert.equal(article.shared.author.name, "Bob");
        await rejected(alice.history.plan(target(article, original)), "FORBIDDEN");
        await rejected(bob.history.plan(target(article, original)), "INVALID");
        const source = await snapshot(bob, article, original);
        article = await save(bob, article, source.content.title, {
          origin: { versionId: original },
          shared: source.shared,
        });
        const plan = await bob.history.plan(target(article));
        article = await bob.history.publish({
          ...target(article),
          ...request(),
          token: plan.token,
          omitMissingImages: false,
        });
        assert.equal(article.shared.author.id, "bob");
        assert.equal(article.translations.en.published.shared.author.id, "alice");
        await rejected(
          storage
            .client("stranger")
            .history.get({ id: article.id, locale: "en", versionId: original }),
          "FORBIDDEN",
        );
      },
    );

    await t.test(
      "unknown historical signatures require administrator review without inferring the current author",
      async () => {
        let article = await save(alice, await create("Unknown historical author"), "Legacy text");
        article = await publish(alice, article);
        const legacy = structuredClone(article);
        delete legacy.shared.author;
        for (const translation of Object.values(legacy.translations)) {
          delete translation.shared;
          delete translation.history;
          if (translation.published) delete translation.published.shared.author;
        }
        await pool`delete from blogs_history where article_id=${article.id}`;
        await pool`update blogs_article set document=${JSON.stringify(legacy)} where id=${article.id}`;
        await db.transaction((tx) => storage.backfillHistory(tx));
        article = await admin.get(article.id);
        const unknownSource = article.translations.en.history.publishedId;
        article = await save(admin, article, "Reviewed current author", {
          shared: { ...article.translations.en.shared, author: { id: "bob", name: "Bob" } },
        });
        article = await publish(bob, article);
        const unknown = await snapshot(bob, article, unknownSource);
        article = await save(bob, article, "Edited unknown history", {
          origin: { versionId: unknownSource, repriseId: randomUUID() },
          shared: unknown.shared,
        });
        const saved = await snapshot(bob, article, article.translations.en.history.currentId);
        assert.equal(saved.shared.author, undefined);
        assert.equal(article.shared.author.id, "bob");
        await rejected(bob.history.plan(target(article)), "AUTHOR_REQUIRED");
        await rejected(
          save(bob, article, "Owner cannot confirm history", {
            origin: { versionId: unknownSource, repriseId: randomUUID() },
            shared: { ...unknown.shared, author: { id: "bob", name: "Bob" } },
          }),
          "FORBIDDEN",
        );
        article = await save(admin, article, "Administrator reviewed history", {
          origin: { versionId: unknownSource, repriseId: randomUUID() },
          shared: { ...unknown.shared, author: { id: "bob", name: "Bob" } },
        });
        const plan = await bob.history.plan(target(article));
        article = await bob.history.publish({
          ...target(article),
          ...request(),
          token: plan.token,
          omitMissingImages: false,
        });
        assert.equal(article.translations.en.published.shared.author.id, "bob");
        assert.equal((await snapshot(bob, article, unknownSource)).shared.author, undefined);
      },
    );

    await t.test("foreign snapshot IDs and languages cannot cross article boundaries", async () => {
      const first = await save(alice, await create("Boundary one"), "One");
      const second = await save(alice, await create("Boundary two"), "Two");
      const foreign = second.translations.en.history.currentId;
      await rejected(snapshot(alice, first, foreign), "NOT_FOUND");
      await rejected(
        snapshot(alice, first, first.translations.en.history.currentId, "fr"),
        "NOT_FOUND",
      );
      await rejected(
        save(alice, first, "Bad source", { origin: { versionId: foreign } }),
        "NOT_FOUND",
      );
      assert.equal((await alice.get(first.id)).version, first.version);
    });

    await t.test(
      "a saved reprise keeps its provenance after its source publication is deleted",
      async () => {
        let article = await save(alice, await create("Pruned source"), "Original source");
        article = await publish(alice, article);
        const source = article.translations.en.history.publishedId;
        article = await save(alice, article, "Later publication");
        article = await publish(alice, article);
        const later = article.translations.en.history.publishedId;
        article = await save(alice, article, "Independent draft", {
          origin: { versionId: source, repriseId: randomUUID() },
        });
        const draft = await snapshot(alice, article, article.translations.en.history.currentId);
        article = await alice.history.delete({ ...target(article, source), ...request() });
        article = await save(alice, article, "Continued draft", {
          origin: { versionId: draft.id },
        });
        const continued = await snapshot(alice, article, article.translations.en.history.currentId);
        assert.equal(continued.repriseId, draft.repriseId);
        assert.equal(continued.sourcePublicationId, source);
        assert.equal(continued.sourcePublicationOrder, draft.sourcePublicationOrder);
        assert.ok(
          !(await alice.history.plan(target(article))).discarded.some(
            (header) => header.id === later,
          ),
        );
      },
    );

    await t.test("concurrent saves allocate exactly one new content version", async () => {
      const article = await save(alice, await create("Concurrency"), "Base");
      const result = await Promise.allSettled([
        save(alice, article, "Concurrent one"),
        save(alice, article, "Concurrent two"),
      ]);
      assert.equal(result.filter((entry) => entry.status === "fulfilled").length, 1);
      assert.equal(result.find((entry) => entry.status === "rejected").reason.code, "CONFLICT");
      assert.equal((await headers(alice, article)).length, 1);
    });

    await t.test(
      "only retained references protect image bytes and history images stay private",
      async () => {
        let article = await create("Image retention");
        const asset = await upload(article);
        article = await save(alice, article, "With image", {
          shared: { ...article.shared, thumbnailId: asset.id },
        });
        article = await publish(alice, article);
        const source = article.translations.en.history.publishedId;
        article = await save(alice, article, "Without image", {
          shared: { ...article.translations.en.shared, thumbnailId: null },
        });
        article = await publish(alice, article);
        const [object] =
          await pool`update blogs_object set created_at=unixepoch() * 1000 - 172800000 where id=${asset.id} returning key`;
        await storage.maintenance();
        await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: object.key }));
        await rejected(storage.readImage(asset.id), "NOT_FOUND");
        assert.deepEqual(Buffer.from((await storage.readImage(asset.id, "bob")).bytes), image);
        article = await alice.history.delete({ ...target(article, source), ...request() });
        await storage.maintenance();
        await assert.rejects(
          s3.send(new HeadObjectCommand({ Bucket: bucket, Key: object.key })),
          (error) => error.$metadata.httpStatusCode === 404,
        );
        assert.equal((await pool`select id from blogs_object where id=${asset.id}`).length, 0);
      },
    );

    await t.test(
      "confirmed missing illustrations can be omitted without rewriting the source",
      async () => {
        let article = await create("Missing image");
        const asset = await upload(article);
        article = await save(alice, article, "Illustrated", {
          markdown: `Text ![illustration](./assets/${asset.id})`,
          shared: { ...article.shared, thumbnailId: asset.id },
        });
        article = await publish(alice, article);
        const source = article.translations.en.history.publishedId;
        const saved = await snapshot(alice, article, source);
        const [object] = await pool`select key from blogs_object where id=${asset.id}`;
        await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: object.key }));
        const plan = await alice.history.plan(target(article, source));
        assert.deepEqual(plan.missingAssetIds, [asset.id]);
        await rejected(
          alice.history.publish({
            ...target(article, source),
            ...request(),
            token: plan.token,
            omitMissingImages: false,
          }),
          "HISTORY_CONFIRMATION_REQUIRED",
        );
        article = await alice.history.publish({
          ...target(article, source),
          ...request(),
          token: plan.token,
          omitMissingImages: true,
        });
        const live = await storage.getPublished("en", article.translations.en.published.slug);
        assert.equal(live.shared.thumbnailId, null);
        assert.ok(!live.assetIds.includes(asset.id));
        const original = await snapshot(alice, article, source);
        assert.deepEqual(original.content, saved.content);
        assert.deepEqual(original.shared, saved.shared);
      },
    );

    await t.test("provider timeouts cannot be confirmed as missing images", async () => {
      let article = await create("Temporary image outage");
      const asset = await upload(article);
      article = await save(alice, article, "Retry image", {
        shared: { ...article.shared, thumbnailId: asset.id },
      });
      const offline = createBlogsStorage({
        ...options,
        s3: {
          send: async (command) => {
            if (command instanceof HeadObjectCommand)
              throw Object.assign(new Error("temporary timeout"), { name: "TimeoutError" });
            return s3.send(command);
          },
        },
      });
      const before = await headers(alice, article);
      await rejected(offline.client("alice").history.plan(target(article)), "STORAGE");
      const plan = await alice.history.plan(target(article));
      await rejected(
        offline.client("alice").history.publish({
          ...target(article),
          ...request(),
          token: plan.token,
          omitMissingImages: true,
        }),
        "STORAGE",
      );
      assert.deepEqual(await headers(alice, article), before);
      assert.equal((await alice.get(article.id)).version, article.version);
    });

    await t.test(
      "history backfill preserves current states and repeats without allocating content",
      async () => {
        let article = await save(alice, await create("Migration"), "Legacy publication");
        article = await publish(alice, article);
        const publication = structuredClone(article.translations.en.published);
        const version = article.version;
        await pool`delete from blogs_history where article_id=${article.id}`;
        await pool`update blogs_article set document=json_remove(document,'$.translations.en.history','$.translations.en.shared') where id=${article.id}`;
        const first = await db.transaction((tx) => storage.backfillHistory(tx));
        assert.equal(first.updated, 1);
        article = await alice.get(article.id);
        const seeded = await headers(alice, article);
        assert.equal(seeded.length, 1);
        assert.equal(seeded[0].state, "publication");
        assert.equal(article.version, version);
        assert.deepEqual(article.translations.en.published, publication);
        assert.equal((await db.transaction((tx) => storage.backfillHistory(tx))).updated, 0);
        assert.deepEqual(await headers(alice, article), seeded);
      },
    );

    await t.test(
      "history backfill captures distinct drafts and publications in each language",
      async () => {
        let article = await save(alice, await create("Localized migration"), "Published English");
        article = await publish(alice, article);
        article = await save(alice, article, "Published French", { locale: "fr" });
        article = await publish(alice, article, "fr");
        article = await save(alice, article, "Pending English");
        const before = structuredClone(article);
        const legacy = structuredClone(article);
        for (const translation of Object.values(legacy.translations)) {
          delete translation.history;
          delete translation.shared;
        }
        await pool`delete from blogs_history where article_id=${article.id}`;
        await pool`update blogs_article set document=${JSON.stringify(legacy)} where id=${article.id}`;
        await db.transaction((tx) => storage.backfillHistory(tx));
        article = await alice.get(article.id);
        assert.deepEqual(article.translations.en.draft, before.translations.en.draft);
        assert.deepEqual(article.translations.en.published, before.translations.en.published);
        assert.deepEqual(article.translations.fr.published, before.translations.fr.published);
        const english = await headers(alice, article);
        const french = await headers(alice, article, "fr");
        assert.equal(english.length, 2);
        assert.equal(french.length, 1);
        assert.equal(
          english.find((header) => header.state === "draft").sourcePublicationId,
          english.find((header) => header.state === "publication").id,
        );
        assert.equal(article.version, before.version);
      },
    );

    await t.test(
      "trusted renames and departing signatures include retained snapshots without new versions",
      async () => {
        let article = await save(alice, await create("Name retention"), "Old signature");
        const original = article.translations.en.history.currentId;
        article = await publish(alice, article);
        article = await save(alice, article, "New text");
        accounts.set("alice", { ...accounts.get("alice"), name: "Alice renamed" });
        assert.equal(
          (await snapshot(alice, article, original)).shared.author.name,
          "Alice renamed",
        );
        const before = (await headers(alice, article)).map((header) => header.id);
        await db.transaction((tx) =>
          storage.snapshotAuthorName(tx, { id: "alice", name: "Alice final signature" }),
        );
        accounts.delete("alice");
        assert.equal(
          (await snapshot(admin, article, original)).shared.author.name,
          "Alice final signature",
        );
        assert.deepEqual(
          (await headers(admin, article)).map((header) => header.id),
          before,
        );
        accounts.set("alice", { id: "alice", name: "Alice", admin: false });
      },
    );

    await t.test(
      "history survives a fresh process without object storage configuration",
      async () => {
        const article = await save(alice, await create("Restart"), "Persistent history");
        const source = new URL(
          "../../registry/components/plugins/blogs/server/storage.server.ts",
          import.meta.url,
        ).href;
        const script = `
        import './tests/drive-storage/register.mjs';
        import assert from 'node:assert/strict';
        import {createClient} from '@libsql/client';
        import { drizzle } from 'drizzle-orm/libsql';
        const { createBlogsStorage } = await import(${JSON.stringify(source)});
        const clientDb = createClient({url: ${JSON.stringify(pool.url)}});
        try {
          const client = createBlogsStorage({ db: drizzle({ client: clientDb }), keyPrefix: 'history-test/blogs/', locales: ['en','fr'], authorize: async () => true, resolveEditor: async () => ({id:'alice',name:'Alice'}) }).client('alice');
          const headers = await client.history.list({id:${JSON.stringify(article.id)},locale:'en'});
          assert.equal(headers.length,1);
          const saved = await client.history.get({id:${JSON.stringify(article.id)},locale:'en',versionId:headers[0].id});
          assert.equal(saved.content.markdown,'Persistent history');
        } finally { clientDb.close(); }
      `;
        await promisify(execFile)(process.execPath, ["--input-type=module", "-e", script], {
          cwd: process.cwd(),
        });
      },
    );
  } finally {
    try {
      const objects = await s3.send(new ListObjectsV2Command({ Bucket: bucket }));
      for (const object of objects.Contents ?? [])
        await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: object.Key }));
      await s3.send(new DeleteBucketCommand({ Bucket: bucket }));
    } finally {
      s3.destroy();
    }
  }
});
