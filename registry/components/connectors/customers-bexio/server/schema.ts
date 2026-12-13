import { sql } from "drizzle-orm";
import {
  integer,
  sqliteTable,
  text,
  uniqueIndex,
  type AnySQLiteColumn,
} from "drizzle-orm/sqlite-core";

import type { BexioSyncStatus } from "@/components/connectors/customers-bexio/contracts";

/** Instantiate with the host's customer membership key; generate migrations in the host. */
export function createBexioContactLinksSchema(customer: {
  id: AnySQLiteColumn<{ data: string; notNull: true }>;
}) {
  return sqliteTable(
    "bexio_contact_link",
    {
      id: text("id")
        .primaryKey()
        .$defaultFn(() => crypto.randomUUID()),
      installationId: text("installation_id").notNull(),
      localCustomerId: text("local_customer_id")
        .notNull()
        .references(() => customer.id, { onDelete: "cascade" }),
      bexioPersonId: integer("bexio_person_id"),
      bexioCompanyId: integer("bexio_company_id"),
      lastSyncedEmail: text("last_synced_email"),
      syncStatus: text("sync_status").$type<BexioSyncStatus>().notNull(),
      lastSyncedAt: integer("last_synced_at", { mode: "timestamp_ms" }),
      lastError: text("last_error"),
      createdAt: integer("created_at", { mode: "timestamp_ms" })
        .notNull()
        .default(sql`(cast(unixepoch('subsec') * 1000 as integer))`),
      updatedAt: integer("updated_at", { mode: "timestamp_ms" })
        .notNull()
        .default(sql`(cast(unixepoch('subsec') * 1000 as integer))`),
    },
    (table) => [
      uniqueIndex("bexio_link_customer_unique").on(table.installationId, table.localCustomerId),
      uniqueIndex("bexio_link_person_unique").on(table.installationId, table.bexioPersonId),
    ],
  );
}
export type BexioContactLinksSchema = ReturnType<typeof createBexioContactLinksSchema>;
