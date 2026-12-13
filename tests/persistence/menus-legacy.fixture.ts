import { menuItems } from "../../registry/components/plugins/menus/server/schema.ts";
export {
  menuItems,
  menuLabels,
  menuCategories,
} from "../../registry/components/plugins/menus/server/schema.ts";
export { pluginLocks } from "../../registry/components/utils/database.ts";
// Only loaded by Kit in a fresh process. Existing consumers required a category.
Object.assign(menuItems.categoryId, { notNull: true });
