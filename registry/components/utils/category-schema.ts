import {
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

import { unorderedCategoryPosition } from "@/components/utils/named-category";

export const sharedCategories = pgTable("forge_category", {
  id: uuid("id").primaryKey().defaultRandom(),
  parentId: uuid("parent_id").references((): AnyPgColumn => sharedCategories.id, {
    onDelete: "restrict",
  }),
  name: text("name").notNull(),
  nameLocale: text("name_locale"),
  translations: jsonb("translations").$type<Record<string, string>>().notNull().default({}),
  slugs: jsonb("slugs").$type<Record<string, string>>().notNull().default({}),
  position: integer("position").notNull().default(unorderedCategoryPosition),
  version: integer("version").notNull().default(1),
});

// Keep the mapping even after a category is deleted so replaying adoption cannot recreate it.
export const categoryImports = pgTable(
  "forge_category_import",
  {
    source: text("source").notNull(),
    sourceId: uuid("source_id").notNull(),
    categoryId: uuid("category_id").notNull(),
  },
  (table) => [primaryKey({ columns: [table.source, table.sourceId] })],
);
