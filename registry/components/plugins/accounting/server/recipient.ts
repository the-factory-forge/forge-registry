import { eq } from "drizzle-orm";

import {
  offerAddressee,
  type OfferInput,
  type OfferRecipient,
} from "@/components/plugins/accounting/offers/model";
import type {
  AccountingCustomerTable,
  AccountingContactTable,
} from "@/components/plugins/accounting/server/schema";
import type { CustomerUserTable } from "@/components/plugins/customers/server/schema";
import type { DatabaseTransaction } from "@/components/utils/database";
export async function accountingRecipient(
  tx: DatabaseTransaction,
  customers: AccountingCustomerTable & Partial<Pick<AccountingContactTable, "name" | "email">>,
  users:
    | (Pick<CustomerUserTable, "id" | "name" | "email"> &
        import("drizzle-orm/sqlite-core").SQLiteTable)
    | undefined,
  customerId: string,
) {
  const identity = users ?? customers;
  if (!identity.name || !identity.email) throw new Error("CUSTOMER_IDENTITY_REQUIRED");
  let query = tx
    .select({
      id: customers.id,
      name: identity.name,
      email: identity.email,
      companyName: customers.companyName,
      street: customers.street,
      city: customers.city,
      addressComplement: customers.addressComplement,
    })
    .from(customers)
    .$dynamic();
  if (users) query = query.innerJoin(users, eq(users.id, customers.id));
  const [recipient] = await query.where(eq(customers.id, customerId));
  if (!recipient) throw new Error("NOT_FOUND");
  return recipient;
}

export async function generateAccountingPdf<
  T extends { recipient: OfferRecipient; content: OfferInput },
>(
  tx: DatabaseTransaction,
  customers: AccountingCustomerTable & Partial<Pick<AccountingContactTable, "name" | "email">>,
  users:
    | (Pick<CustomerUserTable, "id" | "name" | "email"> &
        import("drizzle-orm/sqlite-core").SQLiteTable)
    | undefined,
  row: { customerId: string; issued: T | null },
  render: (document: T) => Promise<Uint8Array>,
) {
  if (!row.issued) throw new Error("NOT_ISSUED");
  const recipient = await accountingRecipient(tx, customers, users, row.customerId);
  const document = {
    ...row.issued,
    recipient: offerAddressee(recipient, row.issued.content.address),
  };
  const bytes = Buffer.from(await render(document));
  if (!bytes.length) throw new Error("EMPTY_PDF");
  return { document, bytes };
}
