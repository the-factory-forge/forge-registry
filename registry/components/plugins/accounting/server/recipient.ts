import { eq } from "drizzle-orm";

import type { OfferRecipient } from "@/components/plugins/accounting/offers/model";
import type {
  CustomersSchema,
  CustomerUserTable,
} from "@/components/plugins/customers/server/schema";
import type { DatabaseTransaction } from "@/components/utils/database";
export async function accountingRecipient(
  tx: DatabaseTransaction,
  customers: CustomersSchema,
  users: CustomerUserTable,
  customerId: string,
) {
  const [recipient] = await tx
    .select({
      id: customers.id,
      name: users.name,
      email: users.email,
      companyName: customers.companyName,
      street: customers.street,
      city: customers.city,
      addressComplement: customers.addressComplement,
    })
    .from(customers)
    .innerJoin(users, eq(users.id, customers.id))
    .where(eq(customers.id, customerId));
  if (!recipient) throw new Error("NOT_FOUND");
  return recipient;
}

export async function generateAccountingPdf<T extends { recipient: OfferRecipient }>(
  tx: DatabaseTransaction,
  customers: CustomersSchema,
  users: CustomerUserTable,
  row: { customerId: string; issued: T | null },
  render: (document: T) => Promise<Uint8Array>,
) {
  if (!row.issued) throw new Error("NOT_ISSUED");
  const recipient = await accountingRecipient(tx, customers, users, row.customerId);
  const document = { ...row.issued, recipient };
  const bytes = Buffer.from(await render(document));
  if (!bytes.length) throw new Error("EMPTY_PDF");
  return { document, bytes };
}
