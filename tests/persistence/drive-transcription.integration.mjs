import "../drive-storage/register.mjs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

import { S3Client } from "@aws-sdk/client-s3";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import {
  createDriveTranscription,
  driveTranscripts,
} from "../../registry/components/connectors/drive-transcription/server/index.ts";
import { DriveTranscriptionError } from "../../registry/components/connectors/drive-transcription/types.ts";
import * as driveSchema from "../../registry/components/plugins/drive/server/schema.ts";
import { createDriveStorage } from "../../registry/components/plugins/drive/server/storage.server.ts";
import { pluginLocks } from "../../registry/components/utils/database.ts";
import { generatedMigration } from "./migrations.mjs";
const { driveSpaces, driveEntries } = driveSchema;

void test("Drive transcripts stay scoped, versioned, durable and safe across concurrent workers", async (t) => {
  const ns = "transcripts_" + randomUUID().replaceAll("-", "");
  const url =
    process.env.TEST_DATABASE_URL ??
    "postgres://drive_test:local_drive_test_only@127.0.0.1:55439/drive_test";
  const admin = postgres(url, { max: 1, onnotice() {} }),
    pool = postgres(url, { max: 8, connection: { search_path: ns }, onnotice() {} }),
    db = drizzle({ client: pool });
  t.after(async () => {
    await pool.end();
    await admin`drop schema if exists ${admin(ns)} cascade`;
    await admin.end();
  });
  await admin`create schema ${admin(ns)}`;
  for (const sql of await generatedMigration({}, { ...driveSchema, pluginLocks, driveTranscripts }))
    await pool.unsafe(sql.replaceAll('"public".', ""));
  const spaceId = randomUUID(),
    scope = { type: "project", id: "alpha" };
  await db.insert(driveSpaces).values({ id: spaceId, entityType: scope.type, entityId: scope.id });
  let allowed = true,
    calls = 0,
    extract = async () => "Initial transcript";
  const options = {
    db,
    async source(actor, input, action) {
      if (!allowed || actor === "stranger" || (actor === "reader" && action !== "read"))
        throw new DriveTranscriptionError("FORBIDDEN");
      const [row] = await db
        .select({ entry: driveEntries })
        .from(driveEntries)
        .innerJoin(driveSpaces, eq(driveSpaces.id, driveEntries.spaceId))
        .where(
          and(
            eq(driveEntries.id, input.entryId),
            eq(driveSpaces.entityType, input.scope.type),
            eq(driveSpaces.entityId, input.scope.id),
          ),
        );
      if (!row) throw new DriveTranscriptionError("NOT_FOUND");
      return { ...row.entry, updatedAt: row.entry.updatedAt.toISOString() };
    },
    async readFile(actor, input) {
      await options.source(actor, input, "read");
      return { bytes: new Uint8Array([1, 2]), contentType: "audio/webm" };
    },
    async transcribe() {
      calls++;
      return extract();
    },
  };
  const service = createDriveTranscription(options),
    client = service.client("staff");
  async function file(name = "Note.webm") {
    const entryId = randomUUID(),
      version = new Date().toISOString();
    await db.insert(driveEntries).values({
      id: entryId,
      spaceId,
      kind: "file",
      name: entryId + name,
      size: 2,
      contentType: "audio/webm",
      state: "ready",
      storageId: randomUUID(),
      storageName: "note-project.webm",
      updatedAt: new Date(version),
    });
    return { scope, entryId, version };
  }
  await t.test("cache reads do not transcribe; fresh instances share corrected text", async () => {
    const input = await file();
    assert.equal(await client.get(input), null);
    assert.equal(calls, 0);
    await assert.rejects(service.client("reader").transcribe(input), { code: "FORBIDDEN" });
    const first = await client.transcribe(input);
    assert.equal(first.text, "Initial transcript");
    const corrected = await client.save({ ...input, revision: 1, text: "Corrected transcript" });
    assert.equal(corrected.revision, 2);
    assert.equal(
      (
        await createDriveTranscription(options)
          .client("staff")
          .transcribe({ ...input, retry: true })
      ).text,
      "Corrected transcript",
    );
    assert.equal(calls, 1);
    await assert.rejects(client.save({ ...input, revision: 1, text: "Stale edit" }), {
      code: "STALE",
    });
    await assert.rejects(service.client("stranger").get(input), { code: "FORBIDDEN" });
    await assert.rejects(client.get({ ...input, scope: { type: "project", id: "other" } }), {
      code: "NOT_FOUND",
    });
    const newer = new Date(Date.parse(input.version) + 1000);
    await db
      .update(driveEntries)
      .set({ updatedAt: newer })
      .where(eq(driveEntries.id, input.entryId));
    await assert.rejects(client.get(input), { code: "STALE" });
    assert.equal(await client.get({ ...input, version: newer.toISOString() }), null);
  });
  await t.test("simultaneous instances reserve one paid call", async () => {
    const input = await file();
    let release, started;
    const gate = new Promise((r) => (release = r)),
      begin = new Promise((r) => (started = r));
    extract = async () => {
      started();
      await gate;
      return "One request";
    };
    const before = calls,
      pending = client.transcribe(input);
    await begin;
    const second = await createDriveTranscription(options).client("staff").transcribe(input);
    assert.equal(second.state, "processing");
    assert.equal(calls, before + 1);
    release();
    assert.equal((await pending).text, "One request");
  });
  await t.test("failed calls need explicit retries; provider diagnostics are private", async () => {
    const input = await file();
    extract = async () => {
      throw new Error("secret provider diagnostics");
    };
    const failed = await client.transcribe(input);
    assert.equal(failed.state, "failed");
    assert.equal(failed.error, "FAILED");
    assert.ok(!JSON.stringify(failed).includes("secret"));
    const before = calls;
    await client.transcribe(input);
    assert.equal(calls, before);
    extract = async () => "Recovered";
    assert.equal((await client.transcribe({ ...input, retry: true })).text, "Recovered");
  });
  await t.test("revoked access cannot receive or persist the paid response", async () => {
    const input = await file();
    extract = async () => {
      allowed = false;
      return "Private text";
    };
    await assert.rejects(client.transcribe(input), { code: "FORBIDDEN" });
    allowed = true;
    assert.equal((await client.get(input)).text, null);
  });
  await t.test("stale workers cannot overwrite a recovered claim", async () => {
    const input = await file();
    let release, started;
    const gate = new Promise((r) => (release = r)),
      begin = new Promise((r) => (started = r));
    extract = async () => {
      started();
      await gate;
      return "Late original";
    };
    const old = client.transcribe(input);
    await begin;
    await db
      .update(driveTranscripts)
      .set({ startedAt: new Date(Date.now() - 300_000) })
      .where(eq(driveTranscripts.entryId, input.entryId));
    extract = async () => "Recovered claim";
    assert.equal((await client.transcribe({ ...input, retry: true })).text, "Recovered claim");
    release();
    await assert.rejects(old, { code: "STALE" });
    assert.equal((await client.get(input)).text, "Recovered claim");
  });
  await t.test(
    "deleting the source cleans transcripts and a changed source rejects late results",
    async () => {
      const input = await file();
      extract = async () => {
        await db
          .update(driveEntries)
          .set({ updatedAt: new Date(Date.parse(input.version) + 5000) })
          .where(eq(driveEntries.id, input.entryId));
        return "Old bytes";
      };
      await assert.rejects(client.transcribe(input), { code: "STALE" });
      await db.delete(driveEntries).where(eq(driveEntries.id, input.entryId));
      assert.equal(
        (
          await db
            .select()
            .from(driveTranscripts)
            .where(eq(driveTranscripts.entryId, input.entryId))
        ).length,
        0,
      );
    },
  );
  await t.test("renaming preserves uploaded audio identity and corrected text", async () => {
    const input = await file();
    await db
      .update(driveEntries)
      .set({ uploadedAt: new Date(input.version) })
      .where(eq(driveEntries.id, input.entryId));
    extract = async () => "Stable audio";
    await client.transcribe(input);
    await client.save({ ...input, revision: 1, text: "Reviewed audio" });
    await db
      .update(driveEntries)
      .set({ name: "Renamed.webm", updatedAt: new Date(Date.parse(input.version) + 1000) })
      .where(eq(driveEntries.id, input.entryId));
    const before = calls;
    assert.equal((await client.transcribe(input)).text, "Reviewed audio");
    assert.equal(calls, before);
  });
  await t.test("a replaced claim cannot start extraction after a delayed download", async () => {
    const input = await file();
    let release, started;
    const gate = new Promise((r) => (release = r)),
      begin = new Promise((r) => (started = r));
    const delayed = createDriveTranscription({
      ...options,
      async readFile(...args) {
        started();
        await gate;
        return options.readFile(...args);
      },
    }).client("staff");
    const before = calls,
      pending = delayed.transcribe(input);
    await begin;
    await db
      .update(driveTranscripts)
      .set({ startedAt: new Date(Date.now() - 300_000) })
      .where(eq(driveTranscripts.entryId, input.entryId));
    extract = async () => "New claim";
    await client.transcribe({ ...input, retry: true });
    release();
    await assert.rejects(pending, { code: "STALE" });
    assert.equal(calls, before + 1);
    assert.equal((await client.get(input)).text, "New claim");
  });
  await t.test("malformed inputs never reach the provider", async () => {
    const before = calls;
    await assert.rejects(client.transcribe({ scope, entryId: "bad", version: "today" }), {
      code: "INVALID",
    });
    assert.equal(calls, before);
  });
  await t.test(
    "Drive supplies private inline audio URLs and rejects unsafe preview formats",
    async () => {
      const s3 = new S3Client({
        region: "us-east-1",
        endpoint: "http://127.0.0.1:19039",
        forcePathStyle: true,
        credentials: { accessKeyId: "fixture", secretAccessKey: "fixture" },
      });
      t.after(() => s3.destroy());
      const storage = createDriveStorage({
        db,
        s3,
        bucket: "fixture",
        keyPrefix: "test/drive/",
        resolveScope: async (actor, scope) =>
          actor === "staff"
            ? {
                scope,
                name: "Project",
                capabilities: {
                  download: true,
                  upload: false,
                  rename: false,
                  delete: false,
                  createFolder: false,
                },
              }
            : null,
        listScopes: async () => ({ items: [] }),
      });
      const input = await file();
      const result = await storage.client("staff").getDownload({ ...input, preview: true });
      const parsed = new URL(result.url);
      assert.equal(parsed.searchParams.get("response-content-type"), "audio/webm");
      assert.equal(parsed.searchParams.get("response-content-disposition"), "inline");
      assert.equal(parsed.searchParams.get("response-cache-control"), "private, no-store");
      await db
        .update(driveEntries)
        .set({ contentType: "text/html" })
        .where(eq(driveEntries.id, input.entryId));
      await assert.rejects(storage.client("staff").getDownload({ ...input, preview: true }), {
        code: "INVALID",
      });
    },
  );
});
