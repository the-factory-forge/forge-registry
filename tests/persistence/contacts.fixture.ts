import { sqliteTable, text } from "drizzle-orm/sqlite-core";

import { createAccountingSchema } from "../../registry/components/plugins/accounting/server/schema.ts";
export const customers = sqliteTable("customer", {
  id: text().primaryKey(),
  name: text().notNull(),
  email: text().notNull(),
  companyName: text(),
  street: text(),
  city: text(),
  addressComplement: text(),
});
export const { offers, documents, invoices, invoiceDocuments } = createAccountingSchema(customers);
