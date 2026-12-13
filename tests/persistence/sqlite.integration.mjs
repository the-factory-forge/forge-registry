import assert from "node:assert/strict";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";

import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/libsql";

import { createSqliteClient } from "../../registry/components/utils/database-client.ts";
import {
  containsPattern,
  matchesPattern,
  pluginLocks,
} from "../../registry/components/utils/database.ts";
import { initializeStorage, sqliteFixture } from "./migrations.mjs";

await test("separate SQLite writers commit exactly once and failed transactions release the lock", async (t) => {
  const pool = await sqliteFixture(t);
  await initializeStorage(pool);
  const other = createSqliteClient(pool.url);
  t.after(() => other.close());
  const db = drizzle({ client: pool.client });
  const peer = drizzle({ client: other });
  assert.throws(() => createSqliteClient("file::memory:"));
  assert.throws(() => createSqliteClient("https://example.invalid"));
  let attempts = 0;
  let entered;
  const locked = new Promise((resolve) => {
    entered = resolve;
  });
  const write = db.transaction(async (tx) => {
    await tx.insert(pluginLocks).values({ key: "aborted" });
    entered();
    await delay(40);
    throw new Error("rollback");
  });
  await locked;
  assert.deepEqual(await peer.select().from(pluginLocks), []);
  const [standalone] = await Promise.all([
    peer.insert(pluginLocks).values({ key: "100%_done" }).returning(),
    peer.transaction(async (tx) => {
      attempts++;
      await tx.insert(pluginLocks).values({ key: "100XXdone" });
    }),
    assert.rejects(write, /rollback/),
  ]);
  assert.equal(attempts, 1);
  assert.deepEqual(standalone, [{ key: "100%_done" }]);
  assert.equal((await db.select().from(pluginLocks)).length, 2);
  assert.deepEqual(await db.select().from(pluginLocks).where(eq(pluginLocks.key, "aborted")), []);
  assert.deepEqual(
    await db
      .select()
      .from(pluginLocks)
      .where(matchesPattern(pluginLocks.key, containsPattern("%_DONE"))),
    standalone,
  );
  assert.deepEqual(await pool`PRAGMA foreign_key_check`, []);
  assert.equal((await pool`PRAGMA integrity_check`)[0].integrity_check, "ok");
});
