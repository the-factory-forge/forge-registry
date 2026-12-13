import { createOffersSchema } from "../../registry/components/plugins/accounting/server/schema.ts";
import { createCustomersSchema } from "../../registry/components/plugins/customers/server/schema.ts";
import { user } from "./auth.schema.fixture.ts";
export { user };
export const customers = createCustomersSchema(user);
export const { offers, documents } = createOffersSchema(customers);
