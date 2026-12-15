import "../drive-storage/register.mjs";
import assert from "node:assert/strict";
import test from "node:test";

import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/libsql";

import {
  emptyOffer,
  emptyLine,
} from "../../registry/components/plugins/accounting/offers/model.ts";
import {
  createAccountingSchema,
  backfillOfferDraftTotals,
  createOffersService,
  createInvoicesService,
} from "../../registry/components/plugins/accounting/server/index.ts";
import { createCustomersSchema } from "../../registry/components/plugins/customers/server/schema.ts";
import { user } from "./auth.schema.fixture.ts";
import { initializeStorage, sqliteFixture } from "./migrations.mjs";
await test("Invoice conversion, corrections, settlement, delivery and deletion are atomic and scoped", async (t) => {
  const pool = await sqliteFixture(t);
  const db = drizzle({ client: pool.client });
  const customers = createCustomersSchema(user),
    schema = createAccountingSchema(customers);
  await initializeStorage(pool, "offers.fixture");
  for (const id of ["a", "b"]) {
    await db.insert(user).values({ id, name: id, email: id + "@example.test" });
    await db.insert(customers).values({ id, city: "Original address" });
  }
  const authorize = async (ctx, action, owner) =>
    ctx === "staff" || ctx === owner || action === "list";
  const options = {
    db,
    users: user,
    customers,
    schema,
    currency: "CHF",
    issuer: "Studio",
    locale: "en",
    authorize,
  };
  const offers = createOffersService({
    ...options,
    renderPdf: async () => Buffer.from("offer"),
  }).client("staff");
  let renders = 0;
  let rejectRender = true,
    rejectSend = true;
  const sent = [];
  const invoices = createInvoicesService({
    ...options,
    today: () => "2026-12-15",
    authorizeOfferRead: (ctx, owner) => authorize(ctx, "read", owner),
    renderPdf: async (i) => {
      renders++;
      if (rejectRender) throw Error("renderer unavailable");
      return Buffer.from([i.token, i.content.title, i.recipient.city].join("/"));
    },
    sendEmail: async (i, bytes) => {
      if (rejectSend) throw Error("delivery failed");
      sent.push([i.token, bytes.toString(), i.recipient.email]);
    },
  });
  const staff = invoices.client("staff"),
    other = invoices.client("b");
  const values = {
    ...emptyOffer("2026-11-01"),
    title: "Agreed",
    lines: [{ ...emptyLine(), description: "Work", priceMinor: 69000, taxBps: 810 }],
  };
  const old = await offers.create("a", values);
  const historical = await offers.issue(old.id, old.version);
  const { roundFinal: _oldMarker, ...snapshot } = historical.issued;
  await db
    .update(schema.offers)
    .set({ issued: snapshot, gross: 74589 })
    .where(eq(schema.offers.id, old.id));
  await initializeStorage(pool, "invoices.fixture", "offers.fixture");
  await db.transaction((tx) => backfillOfferDraftTotals(tx, schema));
  assert.equal((await offers.get(old.id)).gross, 74589);
  assert.equal((await offers.document(old.id)).bytes.toString(), "offer");
  let offer = await offers.create("a", values);
  await assert.rejects(staff.fromOffer(offer.id), /NOT_ACCEPTED/);
  offer = await offers.issue(offer.id, offer.version);
  offer = await offers.decide(offer.id, offer.version, "accepted");
  offer = await offers.save(offer.id, offer.version, { ...values, title: "Next revision" });
  const [draft, retry] = await Promise.all([staff.fromOffer(offer.id), staff.fromOffer(offer.id)]);
  assert.equal(retry.id, draft.id);
  assert.equal(draft.content.title, "Agreed");
  assert.equal(draft.content.dueDate, "2027-01-14");
  await assert.rejects(other.fromOffer(offer.id), /FORBIDDEN/);
  await assert.rejects(other.get(draft.id), /FORBIDDEN/);
  assert.deepEqual((await other.list()).items, []);
  let invoice = await staff.issue(draft.id, draft.version);
  assert.equal(invoice.gross, 74590);
  assert.equal(invoice.status, "open");
  await assert.rejects(other.document(invoice.id), /FORBIDDEN/);
  assert.equal(renders, 0);
  await db.update(customers).set({ city: "Preview address" }).where(eq(customers.id, "a"));
  await assert.rejects(staff.document(invoice.id), /renderer unavailable/);
  rejectRender = false;
  assert.match((await staff.document(invoice.id)).bytes.toString(), /Original address$/);
  await db.update(customers).set({ city: "Delivery address" }).where(eq(customers.id, "a"));
  await db.update(user).set({ email: "billing@example.test" }).where(eq(user.id, "a"));
  await assert.rejects(staff.send(invoice.id, invoice.issued.token), /delivery failed/);
  const attempt = (await staff.get(invoice.id)).deliveryAttempt;
  assert.ok(attempt);
  await assert.rejects(
    invoices.client("staff").send(invoice.id, invoice.issued.token),
    /DELIVERY_PENDING/,
  );
  await assert.rejects(
    staff.delete(invoice.id, (await staff.get(invoice.id)).version),
    /DELIVERY_PENDING/,
  );
  await assert.rejects(
    staff.resolveDelivery(invoice.id, invoice.issued.token, attempt.id, false),
    /DELIVERY_PENDING/,
  );
  await db
    .update(schema.invoices)
    .set({ deliveryAttempt: { ...attempt, reviewAfter: new Date(0).toISOString() } })
    .where(eq(schema.invoices.id, invoice.id));
  await assert.rejects(
    other.resolveDelivery(invoice.id, invoice.issued.token, attempt.id, true),
    /FORBIDDEN/,
  );
  await assert.rejects(
    staff.resolveDelivery(invoice.id, invoice.issued.token, "stale", true),
    /CONFLICT/,
  );
  await staff.resolveDelivery(invoice.id, invoice.issued.token, attempt.id, false);
  rejectSend = false;
  await Promise.all([
    staff.send(invoice.id, invoice.issued.token),
    staff.send(invoice.id, invoice.issued.token),
  ]);
  assert.equal(sent.length, 1);
  assert.equal(sent[0][2], "a@example.test");
  assert.match(sent[0][1], /Original address$/);
  assert.equal(renders, 4);
  invoice = await staff.get(invoice.id);
  assert.equal(invoice.sentTo, "a@example.test");
  const pay = { amountMinor: 20000, date: "2026-12-15" };
  await assert.rejects(other.addPayment(invoice.id, invoice.version, pay), /FORBIDDEN/);
  const paid = await Promise.allSettled([
    staff.addPayment(invoice.id, invoice.version, pay),
    staff.addPayment(invoice.id, invoice.version, pay),
  ]);
  assert.equal(paid.filter((r) => r.status === "fulfilled").length, 1);
  invoice = await staff.get(invoice.id);
  assert.equal(invoice.outstanding, 54590);
  await assert.rejects(
    staff.save(invoice.id, invoice.version, {
      ...invoice.content,
      lines: [{ ...emptyLine(), description: "Small", priceMinor: 1 }],
    }),
    /OVERPAYMENT/,
  );
  const corrected = {
    ...invoice.content,
    title: "Corrected",
    date: "2026-11-01",
    dueDate: "2026-12-14",
  };
  rejectRender = true;
  invoice = await staff.save(invoice.id, invoice.version, corrected);
  assert.equal(renders, 4);
  await assert.rejects(staff.send(invoice.id, invoice.issued.token), /renderer unavailable/);
  assert.equal((await staff.get(invoice.id)).sentAt, null);
  rejectRender = false;
  await db.update(customers).set({ city: "New address" }).where(eq(customers.id, "a"));
  assert.match((await staff.document(invoice.id)).bytes.toString(), /Corrected\/Original address$/);
  assert.equal(invoice.sentAt, null);
  assert.equal(invoice.issued.recipient.city, "Original address");
  assert.equal(invoice.payments.length, 1);
  await assert.rejects(staff.send(invoice.id, sent[0][0]), /CONFLICT/);
  assert.deepEqual(
    (
      await staff.list({
        status: "overdue",
        search: "INV-" + String(invoice.number).padStart(5, "0"),
      })
    ).items.map((r) => r.id),
    [invoice.id],
  );
  invoice = await staff.editPayment(invoice.id, invoice.version, invoice.payments[0].id, {
    ...pay,
    amountMinor: 74590,
  });
  assert.equal(invoice.status, "paid");
  assert.deepEqual((await staff.list({ status: "overdue" })).items, []);
  invoice = await staff.removePayment(invoice.id, invoice.version, invoice.payments[0].id);
  assert.equal(invoice.status, "open");
  await staff.delete(invoice.id, invoice.version);
  const again = await staff.fromOffer(offer.id);
  assert.notEqual(again.number, invoice.number);
  await offers.delete(offer.id, offer.version);
  assert.equal((await staff.get(again.id)).sourceOfferId, null);
  await assert.rejects(db.delete(customers).where(eq(customers.id, "a")));
  const manual = await staff.create("a", again.content);
  assert.equal(manual.sourceOfferId, null);
});
