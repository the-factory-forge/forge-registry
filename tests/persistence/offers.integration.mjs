import "../drive-storage/register.mjs";
import assert from "node:assert/strict";
import test from "node:test";

import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/libsql";

import { DeliveryRejected } from "../../registry/components/plugins/accounting/server/delivery.server.ts";
import { createCustomersSchema } from "../../registry/components/plugins/customers/server/schema.ts";
import { user } from "./auth.schema.fixture.ts";
import { initializeStorage, sqliteFixture } from "./migrations.mjs";
const { createOffersSchema, createOffersService, backfillOfferDraftTotals } =
  await import("../../registry/components/plugins/accounting/server/index.ts");
import {
  emptyOffer,
  emptyLine,
} from "../../registry/components/plugins/accounting/offers/model.ts";
await test("Offers retain issued terms, restrict customer access and make delivery retryable", async (t) => {
  const pool = await sqliteFixture(t);
  const db = drizzle({ client: pool.client });
  const customers = createCustomersSchema(user),
    schema = createOffersSchema(customers);
  await initializeStorage(pool, "offers.fixture");
  for (const id of ["a", "b"]) {
    await db.insert(user).values({ id, name: id, email: id + "@example.test" });
    await db.insert(customers).values({ id, city: "Old address" });
  }
  const sent = [];
  let renders = 0;
  let reject = true;
  let refused = true;
  const service = createOffersService({
    db,
    schema,
    customers,
    users: user,
    currency: "CHF",
    locale: "en",
    issuer: "Studio",
    issuerAddress: "8 Market Street\n1200 Geneva",
    authorize: async (ctx, action, owner) => ctx === "all" || action === "list" || ctx === owner,
    renderPdf: async (i) => {
      renders++;
      return Buffer.from(i.recipient.city + " " + i.content.title);
    },
    sendEmail: async (i, pdf) => {
      if (refused) throw new DeliveryRejected("refused");
      if (reject) throw Error("delivery failed");
      sent.push([i.token, i.recipient.email, pdf.toString()]);
    },
  });
  const staff = service.client("all"),
    limited = service.client("b");
  const input = {
    ...emptyOffer("2026-11-11"),
    title: "Draft",
    lines: [{ ...emptyLine(), description: "Support", priceMinor: 12 }],
  };
  const a = await staff.create("a", input),
    b = await staff.create("b", input);
  await db.update(schema.offers).set({ gross: 12 }).where(eq(schema.offers.id, a.id));
  await db.transaction((tx) => backfillOfferDraftTotals(tx, schema));
  assert.equal((await staff.get(a.id)).gross, 10);
  assert.notEqual(a.number, b.number);
  for (const search of [String(a.number), `#${a.number}`, `#of-${a.number}`]) {
    assert.deepEqual(
      (await staff.list({ search })).items.map((r) => r.id),
      [a.id],
    );
  }
  assert.deepEqual(
    (await limited.list()).items.map((r) => r.id),
    [b.id],
  );
  assert.equal((await limited.list({ customerId: "a" })).items.length, 0);
  await assert.rejects(limited.get(a.id), /FORBIDDEN/);
  await assert.rejects(limited.issue(a.id, a.version), /FORBIDDEN/);
  await assert.rejects(db.delete(customers).where(eq(customers.id, "a")));
  await db.update(customers).set({ city: "Issue address" }).where(eq(customers.id, "a"));
  const issued = await staff.issue(a.id, a.version);
  assert.equal(issued.issued.recipient.city, "Issue address");
  assert.equal((await staff.get(a.id)).issued.issuerAddress, "8 Market Street\n1200 Geneva");
  await assert.rejects(staff.save(a.id, a.version, input), /CONFLICT/);
  await db.update(customers).set({ city: "New address" }).where(eq(customers.id, "a"));
  const decided = await staff.decide(a.id, issued.version, "accepted");
  const edited = await staff.save(a.id, decided.version, { ...input, title: "Revised" });
  assert.equal(edited.status, "accepted");
  assert.equal(edited.issued.content.title, "Draft");
  await assert.rejects(limited.document(a.id), /FORBIDDEN/);
  await assert.rejects(staff.document(b.id), /NOT_ISSUED/);
  assert.equal(renders, 0);
  await db
    .insert(schema.documents)
    .values({ offerId: a.id, pdf: Buffer.from("archived").toString("base64") });
  assert.equal((await staff.document(a.id)).bytes.toString(), "New address Draft");
  await db.update(customers).set({ city: "Delivery address" }).where(eq(customers.id, "a"));
  await db.update(user).set({ email: "orders@example.test" }).where(eq(user.id, "a"));
  await assert.rejects(staff.send(a.id, issued.issued.token), /refused/);
  assert.equal((await staff.get(a.id)).deliveryAttempt, null);
  refused = false;
  await assert.rejects(staff.send(a.id, issued.issued.token), /delivery failed/);
  const attempt = (await staff.get(a.id)).deliveryAttempt;
  assert.ok(attempt);
  await assert.rejects(service.client("all").send(a.id, issued.issued.token), /DELIVERY_PENDING/);
  await assert.rejects(staff.delete(a.id, (await staff.get(a.id)).version), /DELIVERY_PENDING/);
  await assert.rejects(
    staff.resolveDelivery(a.id, issued.issued.token, attempt.id, false),
    /DELIVERY_PENDING/,
  );
  await db
    .update(schema.offers)
    .set({ deliveryAttempt: { ...attempt, reviewAfter: new Date(0).toISOString() } })
    .where(eq(schema.offers.id, a.id));
  await assert.rejects(
    limited.resolveDelivery(a.id, issued.issued.token, attempt.id, true),
    /FORBIDDEN/,
  );
  await assert.rejects(staff.resolveDelivery(a.id, issued.issued.token, "stale", true), /CONFLICT/);
  await staff.resolveDelivery(a.id, issued.issued.token, attempt.id, false);
  assert.equal((await staff.get(a.id)).sentAt, null);
  reject = false;
  await Promise.all([staff.send(a.id, issued.issued.token), staff.send(a.id, issued.issued.token)]);
  assert.deepEqual(sent, [[issued.issued.token, "orders@example.test", "Delivery address Draft"]]);
  assert.equal(renders, 4);
  assert.ok((await staff.get(a.id)).sentAt);
  assert.equal((await staff.get(a.id)).sentTo, "orders@example.test");
  await assert.rejects(staff.issue(a.id, edited.version), /CONFLICT/);
  const renewed = await staff.issue(a.id, (await staff.get(a.id)).version);
  assert.equal(renewed.sentTo, null);
  assert.equal(renewed.number, a.number);
  assert.equal(renewed.status, "pending");
  assert.equal(renewed.sentAt, null);
  assert.equal(renewed.issued.recipient.city, "Delivery address");
  assert.equal(renders, 4);
  assert.equal((await staff.document(a.id)).bytes.toString(), "Delivery address Revised");
  await assert.rejects(staff.send(a.id, issued.issued.token), /CONFLICT/);
});
