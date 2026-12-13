import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
export { menuItems, menuLabels, pluginLocks } from "./menus-legacy.fixture.ts";
export const menuCategories = sqliteTable("menu_category", {
  id: text("id").primaryKey(),
  position: integer("position").notNull(),
  translations: text("translations", { mode: "json" }).notNull(),
});
