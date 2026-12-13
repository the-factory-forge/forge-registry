import { sql } from "drizzle-orm";
import { integer, sqliteTable, text, index, check, primaryKey } from "drizzle-orm/sqlite-core";

import type { MenuLabelIcon } from "@/components/plugins/menus/label-presets";
import type {
  MenuItemSize,
  MenuKind,
  MenuSpiceLevel,
  MenuTranslation,
  WeeklySection,
} from "@/components/plugins/menus/types";

export const menuCategories = sqliteTable("menu_category", {
  id: text("id").primaryKey(),
  version: integer("version").notNull().default(1),
  position: integer("position").notNull(),
  translations: text("translations", { mode: "json" }).$type<Record<string, string>>().notNull(),
  descriptions: text("descriptions", { mode: "json" })
    .$type<Record<string, string>>()
    .notNull()
    .default({}),
});

export const menuCards = sqliteTable("restaurant_menu", {
  id: text("id").primaryKey(),
  version: integer("version").notNull().default(1),
  position: integer("position").notNull(),
  translations: text("translations", { mode: "json" })
    .$type<Record<string, MenuTranslation>>()
    .notNull(),
  published: integer("published", { mode: "boolean" }).notNull().default(false),
  displayMode: text("display_mode").$type<"lines" | "photos">().notNull().default("lines"),
  startDate: text("start_date"),
  endDate: text("end_date"),
  kind: text("kind").$type<MenuKind>().notNull().default("standard"),
  weekdays: text("weekdays", { mode: "json" }).$type<number[]>().notNull().default([]),
  weeklySections: text("weekly_sections", { mode: "json" })
    .$type<WeeklySection[]>()
    .notNull()
    .default([]),
  currencyLabel: text("currency_label"),
  copyRequestId: text("copy_request_id").unique(),
  copySourceId: text("copy_source_id"),
});

export const menuCardSections = sqliteTable(
  "menu_section",
  {
    menuId: text("menu_id")
      .notNull()
      .references(() => menuCards.id, { onDelete: "cascade" }),
    categoryId: text("category_id")
      .notNull()
      .references(() => menuCategories.id, { onDelete: "restrict" }),
    position: integer("position").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.menuId, table.categoryId] }),
    index("menu_section_category").on(table.categoryId),
  ],
);

export const menuLabels = sqliteTable(
  "menu_label",
  {
    id: text("id").primaryKey(),
    kind: text("kind").$type<"allergen" | "dietary">().notNull(),
    icon: text("icon").$type<MenuLabelIcon>(),
    position: integer("position").notNull(),
    translations: text("translations", { mode: "json" }).$type<Record<string, string>>().notNull(),
  },
  (table) => [
    check(
      "menu_label_icon_check",
      sql`${table.icon} is null or ${table.icon} in (
    'leaf', 'vegan', 'fish', 'wheat', 'milk', 'egg', 'nut', 'bean',
    'sprout', 'shrimp', 'shell', 'carrot', 'flower', 'seeds', 'wine', 'check'
  )`,
    ),
  ],
);

export const menuItems = sqliteTable(
  "menu_item",
  {
    id: text("id").primaryKey(),
    version: integer("version").notNull(),
    categoryId: text("category_id").references(() => menuCategories.id, { onDelete: "restrict" }),
    priceMinor: integer("price_minor"),
    sizes: text("sizes", { mode: "json" }).$type<MenuItemSize[]>().notNull().default([]),
    position: integer("position").notNull(),
    visible: integer("visible", { mode: "boolean" }).notNull(),
    soldOut: integer("sold_out", { mode: "boolean" }).notNull(),
    spiceLevel: integer("spice_level").$type<MenuSpiceLevel>().notNull().default(0),
    imageEntryId: text("image_entry_id"),
    labelIds: text("label_ids", { mode: "json" }).$type<string[]>().notNull(),
    translations: text("translations", { mode: "json" })
      .$type<Record<string, MenuTranslation>>()
      .notNull(),
  },
  (table) => [
    index("menu_item_category_position").on(table.categoryId, table.position),
    check("menu_item_spice_level_check", sql`${table.spiceLevel} between 0 and 3`),
    check("menu_item_sizes_check", sql`json_type(${table.sizes}) = 'array'`),
  ],
);

export type MenuCategoryRecord = typeof menuCategories.$inferSelect;
export type MenuItemRecord = typeof menuItems.$inferSelect;
export type MenuLabelRecord = typeof menuLabels.$inferSelect;
