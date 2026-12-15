import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetBucketVersioningCommand,
  GetObjectCommand,
  HeadObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { drizzle } from "drizzle-orm/libsql";

import { createDriveStorage } from "../../registry/components/plugins/drive/server/storage.server.ts";
import { createSqliteClient } from "../../registry/components/utils/database-client.ts";
import { initializeStorage, sqliteFixture } from "./migrations.mjs";

const scope = { type: "project", id: "one" };
const root = { scope, parentId: null };
const day = 86_400_000;

async function setup(t) {
  const pool = await sqliteFixture();
  const bucket = "fixture";
  const objects = new Map();
  const request = {
    ...root,
    requestId: randomUUID(),
    name: "file.txt",
    size: 4,
    contentType: "text/plain",
  };
  const upload = { scope, uploadId: request.requestId };
  let instance;
  let nextCopy;
  let failDelete = false;
  let failures = 0;
  const badRequests = [];

  function open(sql) {
    const s3 = new S3Client({
      region: "us-east-1",
      credentials: { accessKeyId: "fixture", secretAccessKey: "fixture" },
    });
    // No real S3 calls. Capture the source when COPY is accepted, independently
    // of when the provider writes its target and when the client sees a reply.
    s3.send = async (command) => {
      const { Key, CopySource, CopySourceIfMatch } = command.input;
      if (command instanceof GetBucketVersioningCommand) return {};
      if (command instanceof DeleteObjectCommand) {
        if (failDelete && Key.includes("/objects/") && objects.has(Key)) {
          failDelete = false;
          failures++;
          throw new Error("DELETE temporarily unavailable");
        }
        objects.delete(Key);
        return {};
      }
      const bytes = objects.get(Key);
      if (command instanceof HeadObjectCommand && bytes)
        return { ContentLength: bytes.length, ContentType: "text/plain", ETag: bytes };
      if (command instanceof GetObjectCommand && bytes)
        return {
          ContentLength: bytes.length,
          Body: { transformToByteArray: async () => Buffer.from(bytes) },
        };
      if (command instanceof CopyObjectCommand) {
        const source = objects.get(decodeURIComponent(CopySource.slice(bucket.length + 1)));
        assert.ok(source && source === CopySourceIfMatch, "COPY must bind a valid source ETag");
        const write = () => objects.set(Key, source);
        const intercept = nextCopy;
        nextCopy = undefined;
        if (intercept) await intercept(write);
        else write();
        return {};
      }
      if (command instanceof HeadObjectCommand || command instanceof GetObjectCommand)
        throw Object.assign(new Error("NotFound"), {
          name: "NotFound",
          $metadata: { httpStatusCode: 404 },
        });
      badRequests.push(command.constructor.name);
      throw new Error("Unexpected command " + command.constructor.name);
    };
    const drive = createDriveStorage({
      db: drizzle({ client: sql }),
      bucket,
      s3,
      keyPrefix: "test/drive/",
      trash: {},
      resolveScope: async (_, scope) => ({
        scope,
        name: "one",
        capabilities: {
          upload: true,
          createFolder: true,
          delete: true,
          download: true,
          restore: true,
        },
      }),
      listScopes: async () => ({ items: [] }),
    });
    return {
      drive,
      client: drive.client("editor"),
      sql,
      close() {
        sql.close();
        s3.destroy();
      },
    };
  }

  t.after(async () => {
    instance?.close();
    await pool.close();
    assert.deepEqual(badRequests, []);
  });
  await initializeStorage(pool);
  instance = open(pool.client);
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  async function stage(bytes) {
    const ticket = await instance.client.prepareUpload(request);
    assert.equal(ticket.completed, false);
    objects.set(decodeURIComponent(new URL(ticket.url).pathname.slice(1)), bytes);
    return { scope, entryId: ticket.entryId };
  }
  const original = await stage("file");

  async function restart() {
    instance.close();
    instance = open(createSqliteClient(pool.url));
    assert.equal((await instance.sql.execute("PRAGMA journal_mode")).rows[0].journal_mode, "wal");
  }
  async function recover() {
    // Exercise a clean restart, reservation expiry, and subsequent daily passes.
    // No application rows are inserted or altered by the test.
    await restart();
    const passes = [];
    for (const elapsed of [0, 16 * 60_000, day, day, day]) {
      t.mock.timers.tick(elapsed);
      passes.push(await instance.drive.maintenance({ limit: 20 }));
    }
    const entries = (await instance.sql.execute("select state from drive_entry")).rows;
    t.diagnostic(
      JSON.stringify({
        passes,
        entries,
        failedDeletes: failures,
        finalBytes: [...objects]
          .filter(([key]) => key.includes("/objects/"))
          .map(([, bytes]) => bytes),
      }),
    );
    assert.equal(passes.at(-1).failures, 0);
  }
  async function duringCopy(action) {
    const started = Promise.withResolvers();
    const release = Promise.withResolvers();
    nextCopy = async (write) => {
      started.resolve();
      await release.promise;
      write();
    };
    const pending = instance.client.completeUpload(upload).then(
      () => null,
      (error) => error,
    );
    try {
      await Promise.race([
        started.promise,
        pending.then((error) => {
          throw error ?? new Error("COPY did not run");
        }),
      ]);
      await action();
    } finally {
      release.resolve();
    }
    return pending;
  }
  async function cancel() {
    try {
      await instance.client.cancelUpload(upload);
    } catch (error) {
      assert.equal(error.code, "DELETE_PENDING");
    }
  }
  async function remove(entry, trash = false) {
    const client = instance.client;
    const { token } = await client.previewDelete(entry);
    await client[trash ? "trashEntry" : "deleteEntry"]({ ...entry, token });
  }
  return {
    objects,
    original,
    stage,
    restart,
    recover,
    cancel,
    duringCopy,
    remove,
    get client() {
      return instance.client;
    },
    get drive() {
      return instance.drive;
    },
    get failedDeletes() {
      return failures;
    },
    failNextFinalDelete() {
      failDelete = true;
    },
    interceptCopy(handler) {
      nextCopy = handler;
    },
    complete() {
      return instance.client.completeUpload(upload);
    },
    async read(entry) {
      const { bytes } = await instance.drive.readTrustedFile(scope, entry.entryId, 100);
      return Buffer.from(bytes).toString();
    },
  };
}

await test("a late COPY survives one failed compensating DELETE only until recovery", async (t) => {
  const f = await setup(t);
  const result = await f.duringCopy(async () => {
    await f.cancel();
    f.failNextFinalDelete();
  });
  assert.ok(result, "a cancelled upload must not succeed");
  await f.recover();
  assert.equal(f.failedDeletes, 1, "the fault must hit the late object");
  assert.deepEqual((await f.client.listEntries(root)).items, []);
  assert.equal(f.objects.size, 0, "cancelled file still present after restart and maintenance");
});

await test("a timed-out COPY may materialize after cancellation and a restart", async (t) => {
  const f = await setup(t);
  let lateWrite;
  f.interceptCopy((write) => {
    lateWrite = write;
    throw Object.assign(new Error("lost COPY response"), { name: "TimeoutError" });
  });
  await assert.rejects(f.complete());
  assert.equal(typeof lateWrite, "function");
  await f.cancel();
  await f.restart();
  lateWrite();
  await f.recover();
  assert.deepEqual((await f.client.listEntries(root)).items, []);
  assert.equal(f.objects.size, 0, "late remote success has no recoverable cleanup");
});

await test("deleting a space cannot erase cleanup for a late COPY or affect a replacement", async (t) => {
  const f = await setup(t);
  let replacement;
  const result = await f.duringCopy(async () => {
    await f.cancel();
    try {
      await f.drive.deleteSpace("editor", scope);
    } catch (error) {
      assert.ok(["CONFLICT", "DELETE_PENDING"].includes(error.code));
      t.diagnostic("space removal was deferred until cleanup");
      f.failNextFinalDelete();
      return;
    }
    replacement = await f.stage("next");
    await f.complete();
    f.failNextFinalDelete();
  });
  assert.ok(result, "stale completion cannot succeed");
  await f.recover();
  if (!replacement) {
    await f.drive.deleteSpace("editor", scope);
    replacement = await f.stage("next");
    await f.complete();
  }
  assert.equal(await f.read(replacement), "next");
  assert.deepEqual([...f.objects.values()], ["next"], "old object survived space removal");
});

await test("recovery preserves a shared object while its last duplicate is in Trash", async (t) => {
  const f = await setup(t);
  let duplicate;
  const result = await f.duringCopy(async () => {
    await f.complete();
    await f.client.duplicateEntry({ ...f.original, name: "duplicate.txt" });
    await f.remove(f.original);
    const [copy] = (await f.client.listEntries(root)).items;
    duplicate = { scope, entryId: copy.id };
    await f.remove(duplicate, true);
  });
  assert.equal(result, null);
  await f.recover();
  assert.deepEqual([...f.objects.values()], ["file"]);
  await f.client.restoreEntry(duplicate);
  assert.equal(await f.read(duplicate), "file");
  await f.remove(duplicate);
  await f.recover();
  assert.equal(f.objects.size, 0);
});

for (const delay of [day - 60_000, day + 60_000, 91 * day]) {
  await test("an unacknowledged COPY appearing after " + delay + " ms is reclaimed", async (t) => {
    const f = await setup(t);
    let lateWrite;
    f.interceptCopy((write) => {
      lateWrite = write;
      throw new Error("lost COPY response");
    });
    await assert.rejects(f.complete());
    await f.cancel();
    await f.restart();
    t.mock.timers.tick(16 * 60_000);
    await f.drive.maintenance({ limit: 20 });
    t.mock.timers.tick(day - 17 * 60_000);
    if (delay < day) lateWrite();
    t.mock.timers.tick(120_000);
    await f.drive.maintenance({ limit: 20 });
    if (delay >= day) {
      await f.restart();
      t.mock.timers.tick(delay - day - 60_000);
      lateWrite();
      assert.equal(f.objects.size, 1);
    }
    await f.recover();
    assert.deepEqual((await f.client.listEntries(root)).items, []);
    assert.equal(f.objects.size, 0);
  });
}

await test("watching the old key survives space reuse and a failed remote delete", async (t) => {
  const f = await setup(t);
  let lateWrite;
  f.interceptCopy((write) => {
    lateWrite = write;
    throw new Error("timeout");
  });
  await assert.rejects(f.complete());
  await f.cancel();
  await f.recover();
  await f.drive.deleteSpace("editor", scope);
  const replacement = await f.stage("next");
  await f.complete();
  await f.restart();
  t.mock.timers.tick(30 * day);
  lateWrite();
  f.failNextFinalDelete();
  const result = await f.drive.maintenance({ limit: 1 });
  assert.equal(result.failures, 1);
  assert.equal(f.failedDeletes, 1);
  await f.recover();
  assert.equal(await f.read(replacement), "next");
  assert.deepEqual([...f.objects.values()], ["next"]);
});
await test("daily checks progress across failed keys, small batches and restarts", async (t) => {
  const f = await setup(t);
  const writes = [];
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await f.stage("file");
    f.interceptCopy((write) => {
      writes.push(write);
      throw new Error("timeout");
    });
    await assert.rejects(f.complete());
    await f.cancel();
    t.mock.timers.tick(2 * day);
    await f.drive.maintenance({ limit: 20 });
    await f.drive.deleteSpace("editor", scope);
  }
  t.mock.timers.tick(100 * day);
  for (const write of writes) write();
  f.failNextFinalDelete();
  for (let pass = 0; pass < 3; pass++) {
    await f.restart();
    const result = await f.drive.maintenance({ limit: 1 });
    assert.equal(result.operations, 1);
    assert.equal(result.failures, pass === 0 ? 1 : 0);
  }
  assert.equal(f.objects.size, 1);
  await f.recover();
  assert.equal(f.objects.size, 0);
  // An absent key at a prior check cannot prove the remote operation ended.
  writes[0]();
  await f.recover();
  assert.equal(f.objects.size, 0);
});

await test("an unanswered attempt followed by a successful retry protects the last copy in Trash", async (t) => {
  const f = await setup(t);
  f.interceptCopy(() => {
    throw new Error("timeout");
  });
  await assert.rejects(f.complete());
  await f.complete();
  await f.client.duplicateEntry({ ...f.original, name: "kept.txt" });
  await f.remove(f.original);
  const [entry] = (await f.client.listEntries(root)).items;
  const duplicate = { scope, entryId: entry.id };
  await f.remove(duplicate, true);
  await f.recover();
  assert.deepEqual([...f.objects.values()], ["file"]);
  await f.client.restoreEntry(duplicate);
  assert.equal(await f.read(duplicate), "file");
  await f.remove(duplicate);
  await f.recover();
  assert.equal(f.objects.size, 0);
});

await test("the upgrade tracks old cleaned cancellations once and leaves other uploads alone", async (t) => {
  const pool = await sqliteFixture(t);
  await initializeStorage(pool);
  const space = randomUUID();
  await pool`insert into drive_space (id,entity_type,entity_id) values (${space},'project','legacy')`;
  for (const state of ["cancelled", "completed", "active"]) {
    await pool`insert into drive_upload (id,space_id,entry_id,storage_id,storage_name,input,state,expires_at)
    values (${randomUUID()},${space},${randomUUID()},${state},'old.txt','{}',${state},8640000000000000)`;
  }
  const sql = await readFile(new URL("../../docs/drive-copy-watch.sql", import.meta.url), "utf8");
  await pool.client.execute(sql);
  await pool.client.execute(sql);
  assert.deepEqual(await pool`select * from drive_copy_watch`, [
    { storage_id: "cancelled", space_id: space, storage_name: "old.txt", next_check: 0 },
  ]);
});
