import { randomUUID } from "node:crypto";

import { and, asc, desc, eq, or, gt, isNull } from "drizzle-orm";
import { z } from "zod";

import {
  offerInputSchema,
  documentTotals,
  offerStatuses,
  offerSortFields,
  offerDefaultSort,
  issueOffer,
  type Offer,
  type IssuedOffer,
  type OfferInput,
  type OfferRow,
  type OfferSender,
} from "@/components/plugins/accounting/offers/model";
import {
  accountingRecipient,
  generateAccountingPdf,
} from "@/components/plugins/accounting/server/recipient";
import type {
  OffersSchema,
  AccountingCustomerTable,
  AccountingContactTable,
} from "@/components/plugins/accounting/server/schema";
import type { CustomerUserTable } from "@/components/plugins/customers/server/schema";
import {
  directoryQuerySchema,
  matchesPattern,
  containsPattern,
  type PluginDatabase,
  type DatabaseTransaction,
} from "@/components/utils/database";
const key = z.string().min(1).max(250);
const revision = z.int().positive();
const querySchema = directoryQuerySchema.extend({
  customerId: key.optional(),
  status: z.enum(offerStatuses).optional(),
  sort: z
    .object({ field: z.enum(offerSortFields), direction: z.enum(["asc", "desc"]) })
    .default(offerDefaultSort),
});
export type OffersQuery = z.input<typeof querySchema>;
type Action = "list" | "read" | "create" | "edit" | "issue" | "decide" | "send" | "delete";
export interface OffersServiceOptions<C> extends OfferSender {
  db: PluginDatabase;
  schema: OffersSchema;
  customers: AccountingCustomerTable & Partial<Pick<AccountingContactTable, "name" | "email">>;
  users?: CustomerUserTable;
  currency: string;
  locale: string;
  authorize: (
    context: C,
    action: Action,
    customerId?: string,
    offerId?: string,
  ) => Promise<boolean>;
  renderPdf: (issued: IssuedOffer) => Promise<Uint8Array>;
  sendEmail?: (issued: IssuedOffer, pdf: Uint8Array) => Promise<void>;
}
function projection(input: OfferInput, currency: string) {
  const { net, gross } = documentTotals(input.lines, currency, input.pricing);
  return { title: input.title, date: input.date, validUntil: input.validUntil, net, gross };
}
export function createOffersService<C>({
  db,
  schema: { offers },
  customers,
  users,
  currency,
  locale,
  issuer,
  issuerAddress,
  authorize,
  renderPdf,
  sendEmail,
}: OffersServiceOptions<C>) {
  const identity = users ?? customers;
  if (!identity.name || !identity.email) throw new Error("CUSTOMER_IDENTITY_REQUIRED");
  const contactName = identity.name;
  z.string()
    .regex(/^[A-Z]{3}$/)
    .parse(currency);
  new Intl.NumberFormat(locale, { style: "currency", currency });
  z.string().trim().min(1).parse(issuer);
  const address = z.string().trim().max(1000).optional().parse(issuerAddress);
  function client(context: C) {
    async function permit(action: Action, owner?: string, id?: string) {
      if (!(await authorize(context, action, owner, id))) throw new Error("FORBIDDEN");
    }
    async function read(tx: DatabaseTransaction, id: string, action: Action) {
      const q = tx
        .select()
        .from(offers)
        .where(eq(offers.id, key.parse(id)));
      const [row] = await q;
      if (!row) throw new Error("NOT_FOUND");
      await permit(action, row.customerId, row.id);
      return row;
    }
    function mutate(
      id: string,
      version: number,
      action: Action,
      fn: (tx: DatabaseTransaction, offer: Offer) => Promise<Partial<typeof offers.$inferInsert>>,
    ) {
      revision.parse(version);
      return db.transaction(async (tx) => {
        const row = await read(tx, id, action);
        if (row.version !== version) throw new Error("CONFLICT");
        const patch = await fn(tx, row);
        const [result] = await tx
          .update(offers)
          .set({ ...patch, version: version + 1 })
          .where(eq(offers.id, id))
          .returning();
        return result;
      });
    }
    return {
      async list(input: OffersQuery = {}) {
        const q = querySchema.parse(input);
        await permit("list", q.customerId);
        const pattern = containsPattern(q.search);
        const number = Number(/^(?:#(?:of-)?)?(\d{1,10})$/i.exec(q.search)?.[1]);
        const direction = q.sort.direction === "asc" ? asc : desc;
        const listing = db
          .select({
            id: offers.id,
            number: offers.number,
            customerId: offers.customerId,
            issuedCustomer: offers.issuedCustomer,
            company: customers.companyName,
            contact: contactName,
            title: offers.title,
            date: offers.date,
            validUntil: offers.validUntil,
            currency: offers.currency,
            net: offers.net,
            gross: offers.gross,
            status: offers.status,
            sentAt: offers.sentAt,
          })
          .from(offers)
          .innerJoin(customers, eq(customers.id, offers.customerId))
          .$dynamic();
        if (users) listing.innerJoin(users, eq(users.id, customers.id));
        const rows = await listing
          .where(
            and(
              q.customerId ? eq(offers.customerId, q.customerId) : undefined,
              q.status ? eq(offers.status, q.status) : undefined,
              q.search
                ? or(
                    matchesPattern(offers.title, pattern),
                    matchesPattern(offers.issuedCustomer, pattern),
                    and(
                      isNull(offers.issuedCustomer),
                      or(
                        matchesPattern(customers.companyName, pattern),
                        matchesPattern(contactName, pattern),
                      ),
                    ),
                    number <= 2147483647 ? eq(offers.number, number) : undefined,
                  )
                : undefined,
            ),
          )
          .orderBy(direction(offers[q.sort.field]), asc(offers.id))
          .offset(q.cursor)
          .limit(q.pageSize + 1);
        const items: OfferRow[] = [];
        for (const { issuedCustomer, company, contact, sentAt, ...row } of rows.slice(
          0,
          q.pageSize,
        )) {
          if (await authorize(context, "read", row.customerId, row.id))
            items.push({
              ...row,
              customer: issuedCustomer ?? (company || contact),
              sent: !!sentAt,
            });
        }
        return {
          items,
          nextCursor: rows.length > q.pageSize ? String(q.cursor + q.pageSize) : undefined,
        };
      },
      get: (id: string) => read(db, id, "read"),
      async create(owner: string, input: unknown) {
        key.parse(owner);
        const draft = offerInputSchema.parse(input);
        await permit("create", owner);
        const [row] = await db
          .insert(offers)
          .values({
            id: randomUUID(),
            customerId: owner,
            currency,
            draft,
            ...projection(draft, currency),
          })
          .returning();
        return row;
      },
      save: (id: string, version: number, input: unknown) =>
        mutate(id, version, "edit", async (_tx, row) => {
          const draft = offerInputSchema.parse(input);
          return { draft, ...(!row.issued && projection(draft, row.currency)) };
        }),
      issue: (id: string, version: number) =>
        mutate(id, version, "issue", async (tx, row) => {
          const recipient = await accountingRecipient(tx, customers, users, row.customerId);
          const issued = issueOffer(row, recipient, {
            issuer,
            issuerAddress: address,
            locale,
            issuedAt: new Date().toISOString(),
            token: randomUUID(),
          }).issued!;
          return {
            issued,
            draft: null,
            sentAt: null,
            status: "pending",
            issuedCustomer: issued.recipient.companyName || issued.recipient.name,
            ...projection(issued.content, issued.currency),
          };
        }),
      decide: (id: string, version: number, decision: "accepted" | "declined") =>
        mutate(id, version, "decide", async (_tx, row) => {
          if (!row.issued || row.status !== "pending") throw new Error("NOT_PENDING");
          return { status: z.enum(["accepted", "declined"]).parse(decision) };
        }),
      delete: (id: string, version: number) =>
        db.transaction(async (tx) => {
          const row = await read(tx, id, "delete");
          if (row.version !== revision.parse(version)) throw new Error("CONFLICT");
          await tx.delete(offers).where(eq(offers.id, id));
        }),
      document: (id: string) =>
        db.transaction(async (tx) => {
          const row = await read(tx, id, "read");
          const { bytes } = await generateAccountingPdf(tx, customers, users, row, renderPdf);
          return { number: row.number, bytes };
        }),
      send: (id: string, issuedToken: string) =>
        db.transaction(async (tx) => {
          const row = await read(tx, id, "send");
          if (!row.issued || row.issued.token !== key.parse(issuedToken))
            throw new Error("CONFLICT");
          if (row.sentAt) return row;
          if (!sendEmail) throw new Error("MAIL_UNAVAILABLE");
          const { document, bytes } = await generateAccountingPdf(
            tx,
            customers,
            users,
            row,
            renderPdf,
          );
          if (!document.recipient.email?.trim()) throw new Error("RECIPIENT_EMAIL_REQUIRED");
          await sendEmail(document, bytes);
          const [updated] = await tx
            .update(offers)
            .set({ sentAt: new Date().toISOString() })
            .where(eq(offers.id, id))
            .returning();
          return updated;
        }),
    };
  }
  return { client };
}

/** Run once in the host migration transaction when upgrading an existing Offers install. */
export async function backfillOfferDraftTotals(tx: DatabaseTransaction, { offers }: OffersSchema) {
  let after: string | undefined;
  for (;;) {
    const rows = await tx
      .select({ id: offers.id, draft: offers.draft, gross: offers.gross })
      .from(offers)
      .where(
        and(
          eq(offers.currency, "CHF"),
          isNull(offers.issued),
          after ? gt(offers.id, after) : undefined,
        ),
      )
      .orderBy(asc(offers.id))
      .limit(100);
    for (const row of rows) {
      if (!row.draft) continue;
      const { gross } = documentTotals(row.draft.lines, "CHF", row.draft.pricing);
      if (gross !== row.gross) await tx.update(offers).set({ gross }).where(eq(offers.id, row.id));
    }
    if (rows.length < 100) return;
    after = rows[rows.length - 1].id;
  }
}
