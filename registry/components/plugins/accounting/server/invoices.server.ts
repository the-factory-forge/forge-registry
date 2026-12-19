import { randomUUID } from "node:crypto";

import { and, asc, desc, eq, gt, isNull, lt, ne, or } from "drizzle-orm";
import { z } from "zod";

import {
  changeInvoicePayment,
  invoiceBalance,
  invoiceDefaultSort,
  invoiceFilters,
  invoiceInputSchema,
  invoiceSortFields,
  newInvoiceInput,
  reviseInvoice,
  type Invoice,
  type InvoiceInput,
  type InvoicePaymentInput,
  type InvoiceRow,
  type IssuedInvoice,
} from "@/components/plugins/accounting/invoices/model";
import type { OfferRecipient } from "@/components/plugins/accounting/offers/model";
import { accountingRecipient } from "@/components/plugins/accounting/server/recipient";
import type {
  AccountingContactTable,
  AccountingCustomerTable,
  AccountingSchema,
} from "@/components/plugins/accounting/server/schema";
import type { OffersServiceOptions } from "@/components/plugins/accounting/server/service.server";
import {
  matchesPattern,
  containsPattern,
  directoryQuerySchema,
  type DatabaseTransaction,
} from "@/components/utils/database";

const key = z.string().min(1).max(250);
const revision = z.int().positive();
const query = directoryQuerySchema.extend({
  customerId: key.optional(),
  status: z.enum(invoiceFilters).optional(),
  sort: z
    .object({ field: z.enum(invoiceSortFields), direction: z.enum(["asc", "desc"]) })
    .default(invoiceDefaultSort),
});
export type InvoicesQuery = z.input<typeof query>;
type InvoiceAction = "list" | "read" | "create" | "edit" | "issue" | "send" | "payment" | "delete";
export interface InvoicesServiceOptions<C> extends Pick<
  OffersServiceOptions<C>,
  "db" | "currency" | "issuer" | "issuerAddress" | "locale"
> {
  schema: AccountingSchema;
  customers: AccountingCustomerTable & Partial<Pick<AccountingContactTable, "name" | "email">>;
  users?: OffersServiceOptions<C>["users"];
  prepareIssue?: (
    context: C,
    tx: DatabaseTransaction,
    invoice: Invoice,
  ) => Promise<{
    recipient?: OfferRecipient;
    payment?: Record<string, unknown>;
  }>;
  today: () => string;
  authorize: (
    context: C,
    action: InvoiceAction,
    customerId?: string,
    id?: string,
  ) => Promise<boolean>;
  authorizeOfferRead: (context: C, customerId: string, id: string) => Promise<boolean>;
  renderPdf: (invoice: IssuedInvoice) => Promise<Uint8Array>;
  sendEmail?: (invoice: IssuedInvoice, pdf: Uint8Array) => Promise<void>;
}
function projection(row: Invoice) {
  const { title, date, dueDate } = row.content;
  const { net, gross, status, outstanding } = invoiceBalance(row);
  const recipient = row.issued?.recipient;
  return {
    title,
    date,
    dueDate,
    net,
    gross,
    status,
    outstanding,
    issuedCustomer: recipient ? recipient.companyName || recipient.name : null,
  };
}
export function createInvoicesService<C>(options: InvoicesServiceOptions<C>) {
  const {
    db,
    schema: { invoices, offers },
    customers,
    users,
  } = options;
  const identity = users ?? customers;
  if (!identity.name || !identity.email) throw new Error("CUSTOMER_IDENTITY_REQUIRED");
  const contactName = identity.name;
  z.string()
    .regex(/^[A-Z]{3}$/)
    .parse(options.currency);
  new Intl.NumberFormat(options.locale, { style: "currency", currency: options.currency });
  z.string().trim().min(1).parse(options.issuer);
  function client(context: C) {
    async function permit(action: InvoiceAction, owner?: string, id?: string) {
      if (!(await options.authorize(context, action, owner, id))) throw new Error("FORBIDDEN");
    }
    async function read(tx: DatabaseTransaction, id: string, action: InvoiceAction) {
      const select = tx
        .select()
        .from(invoices)
        .where(eq(invoices.id, key.parse(id)));
      const [row] = await select;
      if (!row) throw new Error("NOT_FOUND");
      await permit(action, row.customerId, row.id);
      return row;
    }
    async function write<T>(
      id: string,
      version: number,
      action: InvoiceAction,
      fn: (tx: DatabaseTransaction, row: Invoice) => Promise<T>,
    ) {
      return db.transaction(async (tx) => {
        const row = await read(tx, id, action);
        if (row.version !== revision.parse(version)) throw new Error("CONFLICT");
        return fn(tx, row);
      });
    }
    async function persist(tx: DatabaseTransaction, row: Invoice) {
      const [updated] = await tx
        .update(invoices)
        .set({
          content: row.content,
          issued: row.issued,
          version: row.version,
          payments: row.payments,
          sentAt: row.sentAt,
          ...projection(row),
        })
        .where(eq(invoices.id, row.id))
        .returning();
      return updated;
    }
    async function insert(
      tx: DatabaseTransaction,
      customerId: string,
      currency: string,
      content: InvoiceInput,
      sourceOfferId: string | null,
    ) {
      const draft = { content, currency, payments: [], issued: null };
      const { net, gross, outstanding, status } = invoiceBalance(draft);
      const [row] = await tx
        .insert(invoices)
        .values({
          ...draft,
          id: randomUUID(),
          customerId,
          sourceOfferId,
          net,
          gross,
          outstanding,
          status,
          title: content.title,
          date: content.date,
          dueDate: content.dueDate,
        })
        .returning();
      return row;
    }
    async function publish(tx: DatabaseTransaction, row: Invoice, input: unknown) {
      const previous = row.issued;
      const content = invoiceInputSchema.parse(input);
      const prepared =
        !previous && options.prepareIssue
          ? await options.prepareIssue(context, tx, row)
          : undefined;
      const customer =
        (previous?.content.address && !content.address ? undefined : previous?.recipient) ??
        prepared?.recipient ??
        (await accountingRecipient(tx, customers, users, row.customerId));
      const next = reviseInvoice(row, content, {
        customer,
        payment: previous?.payment ?? prepared?.payment,
        issuer: previous?.issuer ?? options.issuer,
        issuerAddress: previous ? previous.issuerAddress : options.issuerAddress,
        locale: previous?.locale ?? options.locale,
        issuedAt: new Date().toISOString(),
        token: randomUUID(),
      });
      return persist(tx, next);
    }
    function payment(
      id: string,
      version: number,
      paymentId: string,
      input: InvoicePaymentInput | null,
      op: "add" | "edit" | "remove",
    ) {
      return write(id, version, "payment", (tx, row) =>
        persist(tx, changeInvoicePayment(row, key.parse(paymentId), input, op)),
      );
    }
    async function document(row: Invoice) {
      if (!row.issued) throw new Error("NOT_ISSUED");
      const bytes = Buffer.from(await options.renderPdf(row.issued));
      if (!bytes.length) throw new Error("EMPTY_PDF");
      return { bytes };
    }
    return {
      get: (id: string) => read(db, id, "read"),
      async list(input: InvoicesQuery = {}) {
        const q = query.parse(input);
        await permit("list", q.customerId);
        const search = containsPattern(q.search);
        const number = Number(/^(?:INV-)?(\d{1,10})$/i.exec(q.search)?.[1]);
        const order = q.sort.direction === "asc" ? asc : desc;
        const listing = db
          .select({
            id: invoices.id,
            number: invoices.number,
            customerId: invoices.customerId,
            company: customers.companyName,
            contact: contactName,
            issuedCustomer: invoices.issuedCustomer,
            title: invoices.title,
            date: invoices.date,
            dueDate: invoices.dueDate,
            status: invoices.status,
            currency: invoices.currency,
            net: invoices.net,
            gross: invoices.gross,
            outstanding: invoices.outstanding,
            sentAt: invoices.sentAt,
          })
          .from(invoices)
          .innerJoin(customers, eq(customers.id, invoices.customerId))
          .$dynamic();
        if (users) listing.innerJoin(users, eq(users.id, customers.id));
        const records = await listing
          .where(
            and(
              q.customerId ? eq(invoices.customerId, q.customerId) : undefined,
              q.status === "overdue"
                ? and(
                    ne(invoices.status, "draft"),
                    gt(invoices.outstanding, 0),
                    lt(invoices.dueDate, z.iso.date().parse(options.today())),
                  )
                : q.status
                  ? eq(invoices.status, q.status)
                  : undefined,
              q.search
                ? or(
                    matchesPattern(invoices.title, search),
                    matchesPattern(invoices.issuedCustomer, search),
                    and(
                      isNull(invoices.issuedCustomer),
                      or(
                        matchesPattern(customers.companyName, search),
                        matchesPattern(contactName, search),
                      ),
                    ),
                    number <= 2147483647 ? eq(invoices.number, number) : undefined,
                  )
                : undefined,
            ),
          )
          .orderBy(order(invoices[q.sort.field]), asc(invoices.id))
          .offset(q.cursor)
          .limit(q.pageSize + 1);
        const items: InvoiceRow[] = [];
        for (const { company, contact, issuedCustomer, sentAt, ...row } of records.slice(
          0,
          q.pageSize,
        )) {
          if (await options.authorize(context, "read", row.customerId, row.id))
            items.push({
              ...row,
              customer: issuedCustomer ?? (company || contact),
              paid: row.gross - row.outstanding,
              sent: !!sentAt,
            });
        }
        return {
          items,
          nextCursor: records.length > q.pageSize ? String(q.cursor + q.pageSize) : undefined,
        };
      },
      async create(owner: string, input: unknown) {
        const customerId = key.parse(owner),
          content = invoiceInputSchema.parse(input);
        await permit("create", customerId);
        return insert(db, customerId, options.currency, content, null);
      },
      fromOffer: (id: string) =>
        db.transaction(async (tx) => {
          const [offer] = await tx
            .select()
            .from(offers)
            .where(eq(offers.id, key.parse(id)));
          if (!offer) throw new Error("NOT_FOUND");
          if (!(await options.authorizeOfferRead(context, offer.customerId, id)))
            throw new Error("FORBIDDEN");
          const [linked] = await tx.select().from(invoices).where(eq(invoices.sourceOfferId, id));
          if (linked) {
            await permit("read", linked.customerId, linked.id);
            return linked;
          }
          await permit("create", offer.customerId);
          return insert(
            tx,
            offer.customerId,
            offer.currency,
            newInvoiceInput(options.today(), offer),
            offer.id,
          );
        }),
      save: (id: string, version: number, input: unknown) =>
        write(id, version, "edit", (tx, row) =>
          row.issued ? publish(tx, row, input) : persist(tx, reviseInvoice(row, input)),
        ),
      issue: (id: string, version: number) =>
        write(id, version, "issue", (tx, row) => {
          if (row.issued) throw new Error("ALREADY_ISSUED");
          return publish(tx, row, row.content);
        }),
      addPayment: (id: string, version: number, input: InvoicePaymentInput) =>
        payment(id, version, randomUUID(), input, "add"),
      editPayment: (id: string, version: number, paymentId: string, input: InvoicePaymentInput) =>
        payment(id, version, paymentId, input, "edit"),
      removePayment: (id: string, version: number, paymentId: string) =>
        payment(id, version, paymentId, null, "remove"),
      delete: (id: string, version: number) =>
        write(id, version, "delete", async (tx, row) => {
          await tx.delete(invoices).where(eq(invoices.id, row.id));
        }),
      document: (id: string) =>
        db.transaction(async (tx) => {
          const row = await read(tx, id, "read");
          const { bytes } = await document(row);
          return { number: row.number, bytes };
        }),
      recordSent: (id: string, token: string, acceptedAt: string) =>
        db.transaction(async (tx) => {
          const row = await read(tx, id, "send");
          if (!row.issued || row.issued.token !== key.parse(token)) throw new Error("CONFLICT");
          const timestamp = z.iso.datetime({ offset: true }).parse(acceptedAt);
          if (Date.parse(timestamp) < Date.parse(row.issued.issuedAt)) throw new Error("INVALID");
          if (row.sentAt) return row;
          const [updated] = await tx
            .update(invoices)
            .set({ sentAt: timestamp })
            .where(eq(invoices.id, id))
            .returning();
          return updated;
        }),
      send: (id: string, token: string) =>
        db.transaction(async (tx) => {
          const row = await read(tx, id, "send");
          if (!row.issued || row.issued.token !== key.parse(token)) throw new Error("CONFLICT");
          if (row.sentAt) return row;
          if (!options.sendEmail) throw new Error("MAIL_UNAVAILABLE");
          if (!row.issued.recipient.email?.trim()) throw new Error("RECIPIENT_EMAIL_REQUIRED");
          const rendered = await document(row);
          await options.sendEmail(row.issued, rendered.bytes);
          const [updated] = await tx
            .update(invoices)
            .set({ sentAt: new Date().toISOString() })
            .where(eq(invoices.id, id))
            .returning();
          return updated;
        }),
    };
  }
  return { client };
}
