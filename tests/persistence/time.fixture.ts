import { sqliteTable, text } from "drizzle-orm/sqlite-core";

import { createLeaveSchema } from "../../registry/components/plugins/time-tracking/leave/server.ts";
import { createTimeTrackingSchema } from "../../registry/components/plugins/time-tracking/server/schema.ts";
import { sharedCategories } from "../../registry/components/utils/category-schema.ts";

export {
  sharedCategories,
  categoryImports,
} from "../../registry/components/utils/category-schema.ts";
export { pluginLocks } from "../../registry/components/utils/database.ts";
export {
  products,
  productCategoryAssignments,
} from "../../registry/components/plugins/products/server/schema.ts";
export {
  blogsArticles,
  blogsHistory,
  blogsObjects,
  blogsMutations,
  blogsTranslations,
  blogsPublicationCategories,
} from "../../registry/components/plugins/blogs/server/schema.ts";

export const staff = sqliteTable("staff", { id: text().primaryKey() });
export const project = sqliteTable("project", { id: text().primaryKey() });
export const { timeEntries, timeEntryCategories, weeklyTargets } = createTimeTrackingSchema(
  staff,
  project,
);
export const { vacationRequests, vacationAllowances, publicHolidays } = createLeaveSchema(staff);
export const references = sqliteTable("category_reference_fixture", {
  id: text()
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  categoryId: text("category_id")
    .notNull()
    .references(() => sharedCategories.id),
  label: text().notNull(),
});
