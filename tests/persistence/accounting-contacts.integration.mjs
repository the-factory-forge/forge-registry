import "../drive-storage/register.mjs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

import { pgTable, text, uuid } from "drizzle-orm/pg-core";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import { emptyLine } from "../../registry/components/plugins/accounting/pricing.ts";
import {
  createAccountingSchema,
  createInvoicesService,
  createOffersService,
} from "../../registry/components/plugins/accounting/server/index.ts";
import { generatedMigration } from "./migrations.mjs";

await test("UUID contacts, host rollback and external delivery receipts", async (t) => {
  const namespace = "accounting_contacts_" + randomUUID().replaceAll("-", "");
  const url = "postgres://drive_test:local_drive_test_only@127.0.0.1:55439/drive_test";
  const admin = postgres(url, { max: 1, onnotice() {} });
  const pool = postgres(url, { connection: { search_path: namespace }, onnotice() {} });
  const db = drizzle({ client: pool });
  t.after(async () => {
    await pool.end();
    await admin`drop schema if exists ${admin(namespace)} cascade`;
    await admin.end();
  });
  await admin`create schema ${admin(namespace)}`;
  const customers = pgTable("customer", {
    id: uuid().primaryKey(),
    name: text().notNull(),
    email: text().notNull(),
    companyName: text(),
    street: text(),
    city: text(),
    addressComplement: text(),
  });
  const schema = createAccountingSchema(customers);
  for (const sql of await generatedMigration({}, { customers, ...schema }))
    await pool.unsafe(sql.replaceAll('"public".', ""));
  const owner = randomUUID();
  await db.insert(customers).values({ id: owner, name: "Contact", email: "contact@example.test" });
  const options = {
    db,
    customers,
    schema,
    currency: "CHF",
    locale: "fr-CH",
    issuer: "Issuer",
    today: () => "2026-12-03",
    authorize: async (actor) => actor === "admin",
    authorizeOfferRead: async () => false,
    renderPdf: async (issued) => Buffer.from(issued.recipient.name),
    prepareIssue: async (_actor, _tx, row) => ({
      recipient: { id: row.customerId, name: "Project recipient", email: "project@example.test" },
      payment: { account: "frozen" },
    }),
  };
  const service = createInvoicesService(options);
  const staff = service.client("admin");
  const input = {
    title: "Invoice",
    date: "2026-12-03",
    dueDate: "2027-01-03",
    terms: "",
    notes: "",
    lines: [{ ...emptyLine(), description: "Work", priceMinor: 10000 }],
  };
  await assert.rejects(service.client("other").create(owner, input), /FORBIDDEN/);
  await assert.rejects(
    db.transaction(async (tx) => {
      const scopedDb = {
        select: tx.select.bind(tx),
        insert: tx.insert.bind(tx),
        update: tx.update.bind(tx),
        delete: tx.delete.bind(tx),
        transaction: (action) => action(tx),
      };
      const draft = await createInvoicesService({ ...options, db: scopedDb })
        .client("admin")
        .create(owner, input);
      assert.ok(draft.id);
      throw new Error("ROLLBACK");
    }),
    /ROLLBACK/,
  );
  assert.equal((await staff.list()).items.length, 0);
  const draft = await staff.create(owner, input);
  assert.equal((await staff.list({ search: "Contact" })).items[0].id, draft.id);
  const issued = await staff.issue(draft.id, draft.version);
  assert.equal(issued.issued.recipient.name, "Project recipient");
  assert.equal(issued.issued.payment.account, "frozen");
  assert.equal((await staff.document(issued.id)).bytes.toString(), "Project recipient");
  const acceptedAt = new Date(Date.parse(issued.issued.issuedAt) + 1000).toISOString();
  await assert.rejects(staff.recordSent(issued.id, "stale", acceptedAt), /CONFLICT/);
  await assert.rejects(
    service.client("other").recordSent(issued.id, issued.issued.token, acceptedAt),
    /FORBIDDEN/,
  );
  await assert.rejects(
    staff.recordSent(issued.id, issued.issued.token, "2020-01-01T00:00:00Z"),
    /INVALID/,
  );
  const receipts = await Promise.all([
    staff.recordSent(issued.id, issued.issued.token, acceptedAt),
    staff.recordSent(issued.id, issued.issued.token, acceptedAt),
  ]);
  assert.equal(receipts[0].sentAt, acceptedAt);
  assert.equal(receipts[1].sentAt, acceptedAt);

  const offers = createOffersService({
    ...options,
    renderPdf: async () => new Uint8Array([1]),
  }).client("admin");
  const offer = await offers.create(owner, { ...input, validUntil: input.dueDate });
  assert.equal((await offers.list({ search: "Contact" })).items[0].id, offer.id);
  const published = await offers.issue(offer.id, offer.version);
  assert.equal(published.issued.recipient.name, "Contact");
  await offers.decide(published.id, published.version, "accepted");
  const converted = await createInvoicesService({
    ...options,
    authorizeOfferRead: async () => true,
  })
    .client("admin")
    .fromOffer(offer.id);
  assert.equal(converted.customerId, owner);
});
