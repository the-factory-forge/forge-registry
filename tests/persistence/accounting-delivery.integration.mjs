import "../drive-storage/register.mjs";
import assert from "node:assert/strict";
import test from "node:test";

import { createClient } from "@libsql/client";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/libsql";

import { invoiceInput } from "../../registry/components/plugins/accounting/invoices/model.ts";
import {
  emptyOffer,
  emptyLine,
} from "../../registry/components/plugins/accounting/offers/model.ts";
import {
  createAccountingSchema,
  createInvoicesService,
  createOffersService,
} from "../../registry/components/plugins/accounting/server/index.ts";
import { createCustomersSchema } from "../../registry/components/plugins/customers/server/schema.ts";
import { user } from "./auth.schema.fixture.ts";
import { initializeStorage, sqliteFixture } from "./migrations.mjs";

for (const kind of ["offer", "invoice"]) {
  for (const stage of ["PDF", "email"]) {
    await test(`${kind}: another customer can be saved during ${stage}`, async (t) => {
      const pool = await sqliteFixture(t);
      await initializeStorage(pool, "invoices.fixture");
      const db = drizzle({ client: pool.client });
      const customers = createCustomersSchema(user);
      for (const id of ["recipient", "other"]) {
        await db.insert(user).values({ id, name: id, email: id + "@example.test" });
        await db.insert(customers).values({ id, city: "Geneva" });
      }

      // The provider cannot finish until another connection commits. Never wait out a lock.
      const peer = createClient({ url: pool.url, timeout: 0 });
      t.after(() => peer.close());
      const save = () =>
        drizzle({ client: peer })
          .update(customers)
          .set({ city: "Bern" })
          .where(eq(customers.id, "other"));
      const options = {
        db,
        users: user,
        customers,
        schema: createAccountingSchema(customers),
        currency: "CHF",
        issuer: "Studio",
        locale: "en",
        authorize: async () => true,
        renderPdf: async () => {
          if (stage === "PDF") await save();
          return Buffer.from("PDF");
        },
        sendEmail: async () => {
          if (stage === "email") await save();
        },
      };
      const service =
        kind === "offer"
          ? createOffersService(options)
          : createInvoicesService({ ...options, authorizeOfferRead: async () => true });
      const staff = service.client("staff");
      const input = {
        ...emptyOffer("2026-12-15"),
        title: "Maintenance",
        lines: [{ ...emptyLine(), description: "Work", priceMinor: 1000 }],
      };
      const draft = await staff.create("recipient", kind === "offer" ? input : invoiceInput(input));
      const issued = await staff.issue(draft.id, draft.version);
      await staff.send(issued.id, issued.issued.token);
      const [other] = await db.select().from(customers).where(eq(customers.id, "other"));
      assert.equal(other.city, "Bern");
    });
  }
}
