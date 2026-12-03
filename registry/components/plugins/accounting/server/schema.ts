import {
  bigint,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  uuid,
  type AnyPgColumn,
  type PgTable,
} from "drizzle-orm/pg-core";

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
export type AccountingCustomerTable = PgTable & {
  id: AnyPgColumn<{ data: string; notNull: true }>;
  companyName: AnyPgColumn<{ data: string }>;
  street: AnyPgColumn<{ data: string }>;
  city: AnyPgColumn<{ data: string }>;
  addressComplement: AnyPgColumn<{ data: string }>;
};
export type AccountingContactTable = AccountingCustomerTable & {
  name: AnyPgColumn<{ data: string; notNull: true }>;
  email: AnyPgColumn<{ data: string; notNull: true }>;
};
function customerKey(customers: AccountingCustomerTable) {
  return customers.id.getSQLType() === "uuid" ? uuid("customer_id") : text("customer_id");
}
export function createOffersSchema(customers: AccountingCustomerTable) {
  const offers = pgTable(
    "forge_offer",
    {
      id: text("id").primaryKey(),
      number: serial("number").notNull().unique(),
      customerId: customerKey(customers)
        .notNull()
        .references(() => customers.id, { onDelete: "restrict" }),
      version: integer("version").notNull().default(1),
      currency: text("currency").notNull(),
      status: text("status").$type<OfferStatus>().notNull().default("draft"),
      draft: jsonb("draft").$type<OfferInput>(),
      issued: jsonb("issued").$type<IssuedOffer>(),
      issuedCustomer: text("issued_customer"),
      sentAt: text("sent_at"),
      title: text("title").notNull(),
      date: text("date").notNull(),
      validUntil: text("valid_until").notNull(),
      net: bigint("net", { mode: "number" }).notNull(),
      gross: bigint("gross", { mode: "number" }).notNull(),
    },
    (t) => [index("forge_offer_owner").on(t.customerId, t.number)],
  );
  const documents = pgTable("forge_offer_document", {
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
  const invoices = pgTable(
    "forge_invoice",
    {
      id: text("id").primaryKey(),
      number: serial("number").notNull().unique(),
      customerId: customerKey(customers)
        .notNull()
        .references(() => customers.id, { onDelete: "restrict" }),
      sourceOfferId: text("source_offer_id")
        .unique()
        .references(() => offerSchema.offers.id, { onDelete: "set null" }),
      currency: text("currency").notNull(),
      version: integer("version").notNull().default(1),
      content: jsonb("content").$type<InvoiceInput>().notNull(),
      issued: jsonb("issued").$type<IssuedInvoice>(),
      payments: jsonb("payments").$type<InvoicePayment[]>().notNull().default([]),
      sentAt: text("sent_at"),
      title: text("title").notNull(),
      date: text("date").notNull(),
      dueDate: text("due_date").notNull(),
      status: text("status").$type<InvoiceStatus>().notNull(),
      issuedCustomer: text("issued_customer"),
      net: bigint("net", { mode: "number" }).notNull(),
      gross: bigint("gross", { mode: "number" }).notNull(),
      outstanding: bigint("outstanding", { mode: "number" }).notNull(),
    },
    (t) => [index("forge_invoice_owner").on(t.customerId, t.number)],
  );
  const invoiceDocuments = pgTable("forge_invoice_document", {
    invoiceId: text("invoice_id")
      .primaryKey()
      .references(() => invoices.id, { onDelete: "cascade" }),
    pdf: text("pdf_base64").notNull(),
  });
  return { ...offerSchema, invoices, invoiceDocuments };
}
export type AccountingSchema = ReturnType<typeof createAccountingSchema>;
