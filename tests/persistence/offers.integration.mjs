import "../drive-storage/register.mjs";
import assert from "node:assert/strict";
import test from "node:test";

import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/libsql";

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
  await assert.rejects(staff.send(a.id, issued.issued.token), /delivery failed/);
  assert.equal((await staff.get(a.id)).sentAt, null);
  reject = false;
  await Promise.all([staff.send(a.id, issued.issued.token), staff.send(a.id, issued.issued.token)]);
  assert.deepEqual(sent, [[issued.issued.token, "orders@example.test", "Delivery address Draft"]]);
  assert.equal(renders, 3);
  assert.ok((await staff.get(a.id)).sentAt);
  const renewed = await staff.issue(a.id, edited.version);
  assert.equal(renewed.number, a.number);
  assert.equal(renewed.status, "pending");
  assert.equal(renewed.sentAt, null);
  assert.equal(renewed.issued.recipient.city, "Delivery address");
  assert.equal(renders, 3);
  assert.equal((await staff.document(a.id)).bytes.toString(), "Delivery address Revised");
  await assert.rejects(staff.send(a.id, issued.issued.token), /CONFLICT/);

  const address = {
    name: "Other client",
    street: "Rue du Rhône",
    number: "12",
    postal: "1920",
    city: "Martigny",
    country: "",
    email: "billing@example.test",
    complement: "",
  };
  const custom = await staff.create("a", { ...input, address });
  const issuedCustom = await staff.issue(custom.id, custom.version);
  assert.equal(issuedCustom.customerId, "a");
  await db.update(customers).set({ companyName: "Account owner" }).where(eq(customers.id, "a"));
  const listed = (await staff.list({ search: "Other client" })).items.find(
    (row) => row.id === issuedCustom.id,
  );
  assert.equal(listed.customerId, "a");
  assert.equal(listed.customer, "Account owner");
  assert.ok(
    (await staff.list({ search: "Account owner" })).items.some((row) => row.id === listed.id),
  );
  assert.equal(listed.recipientName, "Other client");
  assert.equal(issuedCustom.issued.recipient.name, address.name);
  assert.equal(issuedCustom.issued.recipient.street, "Rue du Rhône 12");
  await staff.send(custom.id, issuedCustom.issued.token);
  assert.deepEqual(sent.at(-1), [issuedCustom.issued.token, address.email, "1920 Martigny Draft"]);
  const noEmail = await staff.create("a", { ...input, address: { ...address, email: "" } });
  const noEmailIssued = await staff.issue(noEmail.id, noEmail.version);
  await assert.rejects(
    staff.send(noEmail.id, noEmailIssued.issued.token),
    /RECIPIENT_EMAIL_REQUIRED/,
  );
  assert.equal(sent.length, 2);
});
