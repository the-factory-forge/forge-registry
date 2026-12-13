import { createAccountingSchema } from "../../registry/components/plugins/accounting/server/schema.ts";
import { customers } from "./offers.fixture.ts";
export * from "./offers.fixture.ts";
export const { invoices, invoiceDocuments } = createAccountingSchema(customers);
