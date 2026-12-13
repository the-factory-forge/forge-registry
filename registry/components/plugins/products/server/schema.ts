import { sql } from "drizzle-orm";
import { primaryKey, check, index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import type { CatalogProduct, Product } from "@/components/plugins/products/model";
import { sharedCategories as productCategories } from "@/components/utils/category-schema";

export { productCategories };

export const products = sqliteTable(
  "forge_product",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    slug: text("slug").unique(),
    name: text("name").notNull(),
    sortName: text("sort_name").generatedAlwaysAs(sql`lower(name)`),
    description: text("description").notNull().default(""),
    characteristics: text("characteristics", { mode: "json" })
      .$type<CatalogProduct["characteristics"]>()
      .notNull()
      .default([]),
    media: text("media", { mode: "json" })
      .$type<NonNullable<Product["media"]>>()
      .notNull()
      .default({}),
    translations: text("translations", { mode: "json" })
      .$type<NonNullable<Product["translations"]>>()
      .notNull()
      .default({}),
    priceMinor: integer("price_minor"),
    published: integer("published", { mode: "boolean" }).notNull().default(false),
    version: integer("version").notNull().default(1),
  },
  (t) => [
    check("forge_product_price_nonnegative", sql`${t.priceMinor} >= 0`),
    index("forge_product_catalog_idx").on(t.published, t.sortName, t.id),
  ],
);

export const productCategoryAssignments = sqliteTable(
  "forge_product_category_assignment",
  {
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    categoryId: text("category_id")
      .notNull()
      .references(() => productCategories.id),
  },
  (t) => [
    primaryKey({ columns: [t.productId, t.categoryId] }),
    index("forge_product_category_products_idx").on(t.categoryId, t.productId),
  ],
);
