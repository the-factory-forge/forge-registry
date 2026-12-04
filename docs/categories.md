# Shared categories

Mount `CategoryEditorPage` from `@forge/category-editor` at `/categories`. Products, Blogs and Time Tracking read the same two-level tree. Each plugin keeps its own assignments. Menu sections belong to Menus.

## Host wiring

Install the storage companion for each participating plugin. Each depends on `@forge/category-storage`. Export `sharedCategories` and `categoryImports` from `@/components/utils/category-schema` and the shared `pluginLocks` table once in the host Drizzle schema. The compatibility exports `productCategories`, `blogsCategories` and `timeCategories` refer to the same table. Omit those aliases from the Drizzle schema index to avoid duplicate table definitions.

Compose the adapters for the plugins installed on this site. Pass the same array as `categoryAdapters` to their storage services. This example wires all three.

```ts
import { blogCategoryUsage } from "@/components/plugins/blogs/server";
import { productCategoryUsage } from "@/components/plugins/products/server";
import { timeCategoryUsage } from "@/components/plugins/time-tracking/server/service.server";
import { createCategoryService } from "@/components/utils/category-storage.server";

const categoryAdapters = [
  blogCategoryUsage(primaryLocale),
  productCategoryUsage,
  timeCategoryUsage(timeSchema),
];
const categories = createCategoryService({ db, isStaff, adapters: categoryAdapters });
```

The host's `isStaff(context, connection)` checks a fresh session for active staff membership, including administrators. For a write, the service checks again after acquiring the category lock. Use the supplied connection for database membership checks. Protect the root route and its server handlers with the same rule. Load `categories.categories(context)` for management. Refresh the tree and affected plugin queries after a successful write. Keep the editor mounted during refreshes so staff retain drafts.

| Editor callback                         | Server call                                                      |
| --------------------------------------- | ---------------------------------------------------------------- |
| `onSave(input, current, createId)`      | `categories.saveCategory(context, input, current, createId)`     |
| `onDelete(id, version)`                 | `categories.deleteCategory(context, id, version)`                |
| `onReplace(id, version, replacementId)` | `categories.deleteCategory(context, id, version, replacementId)` |

Pass `getPublicPath(locale, { id, slug })` when Blogs is installed to edit localized slugs and preview filter links. The staff route uses the complete tree. Each public listing supplies only categories used by its visible content. When a bookmark names a retired category, clear the category filter and preserve other filters.

## Replacement

Deleting an assigned category requires an explicit replacement. The service locks the tree, moves children and updates assignments through every participating adapter in one transaction. Replacing a parent with children requires another main category. When a sibling name is occupied, the incoming child takes the first available suffix, such as `Training-1` or `Training-2`. Its translations and assignments stay with it.

Products retain unique assignments and required parents. Time entries retain their hours. Blogs updates current draft and live references separately and preserves retained versions. A replacement must have the required names for live article languages. A stale revision, missing adapter or failed write rolls back the entire deletion.

## Adopting existing data

1. Follow the host [migration procedure](./persistence.md#existing-host-cutover). Back up the database and stop existing writers. Generate and review an additive migration that creates the shared tables and keeps all legacy trees available during import. Check Drizzle's suggested drops and foreign-key changes before applying it.
2. In the cutover transaction, remove legacy foreign keys that would reject remapped IDs. Import each installed plugin's complete tree in a fixed order, then attach the new foreign keys to `forge_category` and validate them before commit. The host reads its original tables while their data is still available.

   ```ts
   await importProductCategories(tx, oldProductCategories);
   await importBlogCategories(tx, oldBlogCategoryDocuments, primaryLocale);
   await importTimeCategories(tx, oldTimeCategories, timeSchema);
   ```

   Import the helpers from the respective server entrypoints shown above. Pass the blog category documents stored in the old rows. For Products and Time Tracking, pass the named category rows directly.

3. Compare the per-plugin assignment counts, hierarchy and localized public filters with the backup. Start the new services together after verifying the cutover.

The import copies parents before children and records source IDs in `categoryImports`. Earlier trees keep their names when later trees have duplicate siblings. A second run recognizes previously imported records, including categories staff have since deleted. Keep the import mappings.

If two plugins used the same UUID, the incoming plugin receives a fresh ID. Its import updates only that plugin's references. For Blogs this includes ID references in retained versions so restoring one still selects the original category. Ordinary category replacement preserves the captured versions.

A host that removes a plugin must retire its assignments before removing its permanent `categories:usage:<plugin>` marker in the same reviewed migration. Missing a registered adapter blocks changes that need to check or transfer its assignments.
