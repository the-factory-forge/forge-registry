import "../drive-storage/register.mjs";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";

import { drizzle } from "drizzle-orm/libsql";

import {
  generatedMigration,
  initializeStorage,
  sqliteFixture,
} from "../persistence/migrations.mjs";

const { createAgentsConnectionStore, createAgentsStore } =
  await import("../../registry/components/plugins/agents/server/store.server.ts");
const { createAgentsModelConnection } =
  await import("../../registry/components/plugins/agents/server/connection.server.ts");
const { fixture } = await import("./fixture.mjs");

await test("additive model settings migration preserves chats and persists only encrypted keys", async (t) => {
  const pool = await sqliteFixture(t);
  await initializeStorage(pool, "chats.fixture");
  const db = drizzle({ client: pool.client });
  const chat = fixture({ store: createAgentsStore(db) });
  const savedChat = await chat.create();
  await initializeStorage(pool, "agents.fixture", "chats.fixture");
  assert.deepEqual(await generatedMigration("agents.fixture", "agents.fixture"), []);
  assert.equal((await chat.client.get(savedChat.id)).id, savedChat.id);
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ data: [{ id: "example-model" }] }),
  );
  const encryptionKey = randomBytes(32);
  const settings = createAgentsModelConnection({
    store: createAgentsConnectionStore(db),
    encryptionKey,
    authorize: async () => true,
  }).client("admin");
  await settings.save({
    provider: "openai",
    model: "example-model",
    token: "example-private-token",
  });
  const rows = await pool`select document from agents_model_connection`;
  assert.equal(rows.length, 1);
  assert.ok(!JSON.stringify(rows).includes("example-private-token"));
  const fresh = createAgentsModelConnection({
    store: createAgentsConnectionStore(db),
    encryptionKey,
    authorize: async () => true,
  }).client("admin");
  assert.deepEqual(await fresh.get(), { provider: "openai", model: "example-model" });
  await fresh.save({ provider: "openai", model: "example-model" });
  await fresh.remove();
  assert.equal(await settings.get(), null);
  assert.equal((await chat.client.get(savedChat.id)).id, savedChat.id);
});
