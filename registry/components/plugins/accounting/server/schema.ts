import {
  index,
  integer,
  sqliteTable,
  text,
  type AnySQLiteColumn,
  type SQLiteTable,
} from "drizzle-orm/sqlite-core";

import type {
  InvoiceInput,
  IssuedInvoice,
  InvoicePayment,
  InvoiceStatus,
} from "@/components/plugins/accounting/invoices/model";
import type {
  OfferInput,
  IssuedOffer,
  OfferStatus,
} from "@/components/plugins/accounting/offers/model";
export type DeliveryAttempt = {
  id: string;
  recipient: string;
  startedAt: string;
  reviewAfter: string;
};
export type AccountingCustomerTable = SQLiteTable & {
  id: AnySQLiteColumn<{ data: string; notNull: true }>;
  companyName: AnySQLiteColumn<{ data: string }>;
  street: AnySQLiteColumn<{ data: string }>;
  city: AnySQLiteColumn<{ data: string }>;
  addressComplement: AnySQLiteColumn<{ data: string }>;
};
export type AccountingContactTable = AccountingCustomerTable & {
  name: AnySQLiteColumn<{ data: string; notNull: true }>;
  email: AnySQLiteColumn<{ data: string; notNull: true }>;
};
export function createOffersSchema(customers: AccountingCustomerTable) {
  const offers = sqliteTable(
    "forge_offer",
    {
      id: text("id").notNull().unique(),
      number: integer("number").primaryKey({ autoIncrement: true }),
      customerId: text("customer_id")
        .notNull()
        .references(() => customers.id, { onDelete: "restrict" }),
      version: integer("version").notNull().default(1),
      currency: text("currency").notNull(),
      status: text("status").$type<OfferStatus>().notNull().default("draft"),
      draft: text("draft", { mode: "json" }).$type<OfferInput>(),
      issued: text("issued", { mode: "json" }).$type<IssuedOffer>(),
      issuedCustomer: text("issued_customer"),
      sentAt: text("sent_at"),
      sentTo: text("sent_to"),
      deliveryAttempt: text("delivery_attempt", { mode: "json" }).$type<DeliveryAttempt>(),
      title: text("title").notNull(),
      date: text("date").notNull(),
      validUntil: text("valid_until").notNull(),
      net: integer("net").notNull(),
      gross: integer("gross").notNull(),
    },
    (t) => [index("forge_offer_owner").on(t.customerId, t.number)],
  );
  const documents = sqliteTable("forge_offer_document", {
    offerId: text("offer_id")
      .primaryKey()
      .references(() => offers.id, { onDelete: "cascade" }),
    pdf: text("pdf_base64").notNull(),
  });
  return { offers, documents };
}
export type OffersSchema = ReturnType<typeof createOffersSchema>;

export function createAccountingSchema(customers: AccountingCustomerTable) {
  const offerSchema = createOffersSchema(customers);
  const invoices = sqliteTable(
    "forge_invoice",
    {
      id: text("id").notNull().unique(),
      number: integer("number").primaryKey({ autoIncrement: true }),
      customerId: text("customer_id")
        .notNull()
        .references(() => customers.id, { onDelete: "restrict" }),
      sourceOfferId: text("source_offer_id")
        .unique()
        .references(() => offerSchema.offers.id, { onDelete: "set null" }),
      currency: text("currency").notNull(),
      version: integer("version").notNull().default(1),
      content: text("content", { mode: "json" }).$type<InvoiceInput>().notNull(),
      issued: text("issued", { mode: "json" }).$type<IssuedInvoice>(),
      payments: text("payments", { mode: "json" }).$type<InvoicePayment[]>().notNull().default([]),
      sentAt: text("sent_at"),
      sentTo: text("sent_to"),
      deliveryAttempt: text("delivery_attempt", { mode: "json" }).$type<DeliveryAttempt>(),
      title: text("title").notNull(),
      date: text("date").notNull(),
      dueDate: text("due_date").notNull(),
      status: text("status").$type<InvoiceStatus>().notNull(),
      issuedCustomer: text("issued_customer"),
      net: integer("net").notNull(),
      gross: integer("gross").notNull(),
      outstanding: integer("outstanding").notNull(),
    },
    (t) => [index("forge_invoice_owner").on(t.customerId, t.number)],
  );
  const invoiceDocuments = sqliteTable("forge_invoice_document", {
    invoiceId: text("invoice_id")
      .primaryKey()
      .references(() => invoices.id, { onDelete: "cascade" }),
    pdf: text("pdf_base64").notNull(),
  });
  return { ...offerSchema, invoices, invoiceDocuments };
}
export type AccountingSchema = ReturnType<typeof createAccountingSchema>;
