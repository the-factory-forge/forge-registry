import "./drive-storage/register.mjs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

import { drizzle } from "drizzle-orm/libsql";

import { createNotifications } from "../registry/components/core/notifications/server.ts";
const { supportNotifications } =
  await import("../registry/components/core/supports-notifications/server.ts");
const { createSupportsStorage } =
  await import("../registry/components/plugins/supports/server/storage.server.ts");
import { initializeStorage, sqliteFixture } from "./persistence/migrations.mjs";
import { devices, deliveries, user } from "./persistence/notifications.ts";

async function fixture(t) {
  const pool = await sqliteFixture(t);
  await initializeStorage(pool, "notifications");
  const db = drizzle({ client: pool.client });
  await db
    .insert(user)
    .values(["owner", "other"].map((id) => ({ id, name: id, email: id + "@example.test" })));
  const queue = createNotifications(db, { devices, deliveries });
  const subscription = {
    endpoint: "https://example.test/owner",
    keys: { auth: "auth", p256dh: "key" },
  };
  await queue.subscribe("owner", "fr", subscription);
  return { db, queue, subscription };
}
const allow = async () => true;
void test("ticket authors receive only new, non-self activity with private text omitted", async (t) => {
  const { db, queue, subscription } = await fixture(t);
  await queue.subscribe("other", "en", { ...subscription, endpoint: "https://example.test/other" });
  const alerts = supportNotifications({
    enqueue: queue.enqueue,
    siteName: "Site",
    ticketPath: (locale, id) => `/${locale}/tickets/${id}`,
  });
  const storage = createSupportsStorage({
    db,
    keyPrefix: "",
    authorize: async () => true,
    resolveActor: async (id) => ({ kind: "staff", id, name: id }),
    onMutation: alerts.onMutation,
  });
  const owner = storage.client("owner");
  const other = storage.client("other");
  const { id } = await owner.create({
    title: "Private title",
    description: "Private details",
    requestId: randomUUID(),
    type: "support",
    attachmentIds: [],
  });
  const comment = { id, requestId: randomUUID(), body: "Private reply", attachmentIds: [] };
  await owner.comment(comment);
  await other.setPriority(id, "P1");
  const imports = alerts.withImports(storage.integration);
  const imported = {
    id: randomUUID(),
    kind: "comment",
    author: { id: "github:42", name: "staff" },
    body: "old",
    status: null,
    createdAt: new Date(0).toISOString(),
  };
  await db.transaction((tx) => imports.apply(tx, id, imported));
  await db.transaction((tx) =>
    imports.apply(tx, id, {
      ...imported,
      id: randomUUID(),
      createdAt: new Date().toISOString(),
      author: { id: "github:67", name: "automation[bot]" },
    }),
  );
  assert.deepEqual(await db.select().from(deliveries), []);
  const reply = { ...comment, requestId: randomUUID() };
  await other.comment(reply);
  await other.comment(reply);
  await other.setStatus(id, "closed");
  await other.setStatus(id, "closed");
  await other.setStatus(id, "open");
  await other.setStatus(id, "canceled");
  const messages = [];
  await queue.process(allow, async (device, payload) => {
    assert.deepEqual(device, subscription);
    assert.equal(payload.url, `/fr/tickets/${id}`);
    assert.equal(payload.title, "Site");
    assert.equal(payload.tag, `supports:${id}`);
    messages.push(payload.body);
    return "sent";
  });
  assert.deepEqual(
    messages.sort((a, b) => a.localeCompare(b)),
    [
      "Nouvelle réponse à votre demande",
      "Votre demande a été résolue",
      "Votre demande a été rouverte",
      "Votre demande a été annulée",
    ].sort((a, b) => a.localeCompare(b)),
  );
  assert.deepEqual(await db.select().from(deliveries), []);
});

void test("claims, retries, revoked access and account changes protect device ownership", async (t) => {
  const { db, queue, subscription } = await fixture(t);
  const enqueue = () =>
    db.transaction((tx) =>
      queue.enqueue(tx, "owner", "test", new Date(), () => ({
        title: "Site",
        body: "Message",
        tag: "test",
        url: "/",
      })),
    );
  await enqueue();
  await enqueue();
  await queue.unsubscribe("other", subscription.endpoint);
  assert.equal(await queue.isRegistered("owner", subscription.endpoint), true);
  const send = t.mock.fn(async () => "retry");
  await Promise.all([queue.process(allow, send), queue.process(allow, send)]);
  assert.equal(send.mock.callCount(), 1);
  for (let i = 1; i < 5; i++) {
    await db.update(deliveries).set({ dueAt: new Date(0) });
    await queue.process(allow, send);
  }
  assert.equal(send.mock.callCount(), 5);
  assert.deepEqual(await db.select().from(deliveries), []);
  await enqueue();
  await queue.subscribe("other", "en", subscription);
  assert.equal(await queue.isRegistered("owner", subscription.endpoint), false);
  assert.deepEqual(await db.select().from(deliveries), []);
  await queue.subscribe("owner", "fr", subscription);
  await enqueue();
  await queue.process(async () => false, send);
  assert.equal(send.mock.callCount(), 5);
  assert.equal(await queue.isRegistered("owner", subscription.endpoint), false);
  await queue.subscribe("owner", "fr", subscription);
  await enqueue();
  await queue.process(allow, async () => "expired");
  assert.deepEqual(await db.select().from(devices), []);
  assert.deepEqual(await db.select().from(deliveries), []);
});
