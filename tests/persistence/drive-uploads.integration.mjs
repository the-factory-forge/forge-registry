import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetBucketVersioningCommand,
  HeadObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";

import { driveSpaces } from "../../registry/components/plugins/drive/server/schema.ts";
import { createDriveStorage } from "../../registry/components/plugins/drive/server/storage.server.ts";
import { initializeStorage, sqliteFixture } from "./migrations.mjs";

const scope = { type: "project", id: "one" };
const root = { scope, parentId: null };

async function fixture(t) {
  const pool = await sqliteFixture(t);
  await initializeStorage(pool);
  // Fail immediately on a held writer. A retry timeout must never release the S3 gate.
  const peer = createClient({ url: pool.url, timeout: 0 });
  const s3 = new S3Client({
    region: "us-east-1",
    credentials: { accessKeyId: "fixture", secretAccessKey: "fixture" },
  });
  t.after(() => {
    peer.close();
    s3.destroy();
  });
  const permissions = { upload: true, createFolder: true, delete: true, download: true };
  const options = {
    bucket: "fixture",
    keyPrefix: "test/drive/",
    s3,
    resolveScope: async (_, scope) => ({ scope, name: scope.id, capabilities: permissions }),
    listScopes: async () => ({ items: [] }),
  };
  const drive = (client) => createDriveStorage({ ...options, db: drizzle({ client }) });
  const storage = drive(pool.client);
  const client = storage.client("editor");
  const peerStorage = drive(peer);
  const writer = peerStorage.client("editor");
  const objects = new Map();
  let pause;
  s3.send = async (command) => {
    const { Key, CopySource, CopySourceIfMatch } = command.input;
    if (command instanceof GetBucketVersioningCommand) return {};
    const source = CopySource && objects.get(CopySource.slice("fixture/".length));
    if (pause && command instanceof pause.type) {
      const gate = pause;
      pause = undefined;
      gate.started.resolve();
      await gate.resume.promise;
    }
    if (command instanceof DeleteObjectCommand) {
      objects.delete(Key);
      return {};
    }
    if (command instanceof HeadObjectCommand) {
      const bytes = objects.get(Key);
      assert.ok(bytes);
      return { ContentLength: bytes.length, ContentType: "text/plain", ETag: bytes };
    }
    assert.ok(command instanceof CopyObjectCommand);
    assert.ok(source);
    assert.equal(CopySourceIfMatch, source);
    objects.set(Key, source);
    return {};
  };
  const input = {
    ...root,
    requestId: randomUUID(),
    name: "file.txt",
    size: 4,
    contentType: "text/plain",
  };
  const ticket = await client.prepareUpload(input);
  const staging = new URL(ticket.url).pathname.slice(1);
  objects.set(staging, "file");
  const upload = { scope, uploadId: ticket.id };
  async function paused(type, action, operation = () => client.completeUpload(upload)) {
    const gate = { type, started: Promise.withResolvers(), resume: Promise.withResolvers() };
    pause = gate;
    const pending = operation();
    await Promise.race([
      gate.started.promise,
      pending.then(() => assert.fail("S3 was never called")),
    ]);
    try {
      await action();
    } finally {
      gate.resume.resolve();
      await pending;
    }
  }
  return {
    client,
    writer,
    paused,
    objects,
    upload,
    permissions,
    staging,
    ticket,
    input,
    peerStorage,
    storage,
    pool,
    options,
    s3,
  };
}

for (const step of [HeadObjectCommand, CopyObjectCommand]) {
  await test(`Drive commits another save while ${step.name} is paused`, async (t) => {
    const { client, writer, paused } = await fixture(t);
    await paused(step, async () => {
      await writer.createFolder({ ...root, name: "Saved" });
      const { items } = await client.listEntries(root);
      assert.deepEqual(
        items.map((item) => item.name),
        ["Saved"],
      );
    });
    const { items } = await client.listEntries(root);
    assert.deepEqual(items.map((item) => item.name).sort(), ["Saved", "file.txt"]);
  });
}

await test("cancellation during a copy cannot publish or leak the late object", async (t) => {
  const { client, writer, paused, upload, objects } = await fixture(t);
  await assert.rejects(
    paused(CopyObjectCommand, () => writer.cancelUpload(upload)),
    { code: "EXPIRED" },
  );
  assert.deepEqual((await client.listEntries(root)).items, []);
  assert.equal(objects.size, 0);
});

await test("a completed reservation rejects bytes from a replayed PUT seen by a delayed HEAD", async (t) => {
  const { writer, paused, upload, objects, staging } = await fixture(t);
  await paused(HeadObjectCommand, async () => {
    await writer.completeUpload(upload);
    objects.set(staging, "late");
  });
  assert.deepEqual([...objects.values()], ["file"]);
});

await test("revocation during a copy prevents publication and allows a later authorized retry", async (t) => {
  const { client, paused, upload, permissions } = await fixture(t);
  await assert.rejects(
    paused(CopyObjectCommand, () => {
      permissions.upload = false;
    }),
    { code: "FORBIDDEN" },
  );
  assert.deepEqual((await client.listEntries(root)).items, []);
  permissions.upload = true;
  await client.completeUpload(upload);
  assert.equal((await client.listEntries(root)).items.length, 1);
});

await test("deleting the winner while another copy runs retains only referenced bytes", async (t) => {
  const { writer, paused, upload, objects, ticket } = await fixture(t);
  const original = { scope, entryId: ticket.entryId };
  await paused(CopyObjectCommand, async () => {
    await writer.completeUpload(upload);
    await writer.duplicateEntry({ ...original, name: "duplicate.txt" });
    await writer.deleteEntry({ ...original, ...(await writer.previewDelete(original)) });
  });
  assert.deepEqual([...objects.values()], ["file"]);
  const [copy] = (await writer.listEntries(root)).items;
  const duplicate = { scope, entryId: copy.id };
  await writer.deleteEntry({ ...duplicate, ...(await writer.previewDelete(duplicate)) });
  assert.equal(objects.size, 0);
});

await test("reusing a request ID during HEAD cannot publish an older upload", async (t) => {
  const { client, writer, paused, upload, peerStorage, input, objects } = await fixture(t);
  await assert.rejects(
    paused(HeadObjectCommand, async () => {
      await writer.cancelUpload(upload);
      await peerStorage.deleteSpace("editor", scope);
      const replacement = await writer.prepareUpload(input);
      objects.set(new URL(replacement.url).pathname.slice(1), "next");
    }),
    { code: "CONFLICT" },
  );
  assert.deepEqual((await client.listEntries(root)).items, []);
  await writer.completeUpload(upload);
  assert.deepEqual([...objects.values()], ["next"]);
});

await test("a late object deletion cannot remove a replacement or bypass the entity guard", async (t) => {
  const { client, writer, paused, upload, peerStorage, ticket, input, objects } = await fixture(t);
  await client.completeUpload(upload);
  const file = { scope, entryId: ticket.entryId };
  const preview = await client.previewDelete(file);
  await paused(
    DeleteObjectCommand,
    async () => {
      await writer.createFolder({ ...root, scope: { ...scope, id: "other" }, name: "Saved" });
      await assert.rejects(peerStorage.deleteSpace("editor", scope), { code: "CONFLICT" });
      await assert.rejects(writer.duplicateEntry({ ...file, name: "Late copy" }), {
        code: "CONFLICT",
      });
      const retry = await peerStorage.maintenance({ limit: 1 });
      assert.equal(retry.failures, 0);
      await peerStorage.deleteSpace("editor", scope);
      const replacement = await writer.prepareUpload(input);
      objects.set(new URL(replacement.url).pathname.slice(1), "next");
      await writer.completeUpload(upload);
    },
    () => client.deleteEntry({ ...file, token: preview.token }),
  );
  assert.deepEqual([...objects.values()], ["next"]);
  assert.equal((await client.listEntries(root)).items.length, 1);
});

await test("a failed staging cleanup can be retried without extending a reused reservation", async (t) => {
  const { pool, client, writer, storage, peerStorage, paused, upload, s3, input } =
    await fixture(t);
  await pool`update drive_upload set expires_at=0 where id=${upload.uploadId}`;
  const send = s3.send.bind(s3);
  s3.send = async () => {
    throw new Error("offline");
  };
  assert.equal((await storage.maintenance({ limit: 1 })).failures, 1);
  s3.send = send;
  await paused(
    DeleteObjectCommand,
    async () => {
      await assert.rejects(writer.completeUpload(upload), { code: "EXPIRED" });
      await peerStorage.maintenance({ limit: 2 });
      await peerStorage.deleteSpace("editor", scope);
      await writer.prepareUpload(input);
    },
    () => storage.maintenance({ limit: 1 }),
  );
  const afterExpiry = Date.now() + 16 * 60_000;
  t.mock.method(Date, "now", () => afterExpiry);
  await assert.rejects(client.prepareUpload(input), { code: "EXPIRED" });
});

await test("a late COPY cannot outlive a DELETE that is still awaiting its response", async (t) => {
  const { writer, paused, upload, objects, s3 } = await fixture(t);
  const removed = Promise.withResolvers();
  const release = Promise.withResolvers();
  const send = s3.send.bind(s3);
  s3.send = async (command) => {
    const result = await send(command);
    if (command instanceof DeleteObjectCommand) {
      s3.send = send;
      removed.resolve();
      await release.promise;
    }
    return result;
  };
  let cancelling = Promise.resolve();
  try {
    await assert.rejects(
      paused(CopyObjectCommand, async () => {
        cancelling = writer.cancelUpload(upload);
        await removed.promise;
      }),
      { code: "EXPIRED" },
    );
  } finally {
    release.resolve();
    await cancelling;
  }
  assert.equal(objects.size, 0);
});

await test("maintenance recovers when the first cleanup of a cancelled late copy fails", async (t) => {
  const { writer, paused, upload, objects, peerStorage, pool, s3 } = await fixture(t);
  let failed = false;
  await assert.rejects(
    paused(CopyObjectCommand, async () => {
      await writer.cancelUpload(upload);
      const send = s3.send.bind(s3);
      s3.send = async (command) => {
        if (
          !failed &&
          command instanceof DeleteObjectCommand &&
          command.input.Key.includes("/objects/")
        ) {
          failed = true;
          throw new Error("Temporary object store failure");
        }
        return send(command);
      };
    }),
  );
  assert.ok(failed);
  await assert.rejects(peerStorage.deleteSpace("editor", scope), { code: "CONFLICT" });
  await pool.client.execute("update drive_upload set expires_at = 0");
  for (let pass = 0; pass < 2; pass++) {
    const result = await peerStorage.maintenance({ limit: 20 });
    assert.equal(result.failures, 0);
  }
  assert.equal((await pool.client.execute("select id from drive_entry")).rows.length, 0);
  assert.equal(objects.size, 0, "The final key must be removed even after a transient error");
  await peerStorage.deleteSpace("editor", scope);
});

await test("scope authorization sees uncommitted metadata and can roll back the new space", async (t) => {
  const { pool, options } = await fixture(t);
  const created = { type: "project", id: "new" };
  const client = createDriveStorage({
    ...options,
    db: drizzle({ client: pool.client }),
    resolveScope: async (context, scope, tx) => {
      if (
        tx &&
        (await tx.select().from(driveSpaces)).some((space) => space.entityId === created.id)
      )
        return null;
      return options.resolveScope(context, scope);
    },
  }).client("editor");
  await assert.rejects(client.createFolder({ scope: created, parentId: null, name: "Private" }), {
    code: "NOT_FOUND",
  });
  assert.equal(
    (await pool.client.execute("select id from drive_space where entity_id='new'")).rows.length,
    0,
  );
});
