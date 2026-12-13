import { sqliteTable, text, type AnySQLiteColumn, type SQLiteTable } from "drizzle-orm/sqlite-core";

export type CustomerUserTable = SQLiteTable & {
  id: AnySQLiteColumn<{ data: string; notNull: true }>;
  name: AnySQLiteColumn<{ data: string; notNull: true }>;
  email: AnySQLiteColumn<{ data: string; notNull: true }>;
  emailVerified: AnySQLiteColumn<{ data: boolean; notNull: true }>;
  image: AnySQLiteColumn<{ data: string }>;
  banned: AnySQLiteColumn<{ data: boolean }>;
};

/** Instantiate once in the host schema, using its actual Better Auth user table. */
export function createCustomersSchema(user: Pick<CustomerUserTable, "id">) {
  return sqliteTable("customer_profile", {
    id: text("id")
      .primaryKey()
      .references(() => user.id, { onDelete: "cascade" }),
    companyName: text("company_name"),
    phoneNumber: text("phone_number"),
    street: text("street"),
    city: text("city"),
    addressComplement: text("address_complement"),
  });
}
export type CustomersSchema = ReturnType<typeof createCustomersSchema>;
export type CustomerProfile = CustomersSchema["$inferSelect"];
