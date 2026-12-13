import {
  integer,
  sqliteTable,
  primaryKey,
  text,
  type AnySQLiteColumn,
} from "drizzle-orm/sqlite-core";

import { unorderedCategoryPosition } from "@/components/utils/named-category";

export const sharedCategories = sqliteTable("forge_category", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  parentId: text("parent_id").references((): AnySQLiteColumn => sharedCategories.id, {
    onDelete: "restrict",
  }),
  name: text("name").notNull(),
  nameLocale: text("name_locale"),
  translations: text("translations", { mode: "json" })
    .$type<Record<string, string>>()
    .notNull()
    .default({}),
  slugs: text("slugs", { mode: "json" }).$type<Record<string, string>>().notNull().default({}),
  position: integer("position").notNull().default(unorderedCategoryPosition),
  version: integer("version").notNull().default(1),
});

// Keep the mapping even after a category is deleted so replaying adoption cannot recreate it.
export const categoryImports = sqliteTable(
  "forge_category_import",
  {
    source: text("source").notNull(),
    sourceId: text("source_id").notNull(),
    categoryId: text("category_id").notNull(),
  },
  (table) => [primaryKey({ columns: [table.source, table.sourceId] })],
);
