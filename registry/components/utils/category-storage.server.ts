import { asc, eq, like } from "drizzle-orm";
import { z } from "zod";

import { categoryImports, sharedCategories } from "@/components/utils/category-schema";
import {
  lockPlugin,
  pluginLocks,
  type DatabaseTransaction,
  type PluginDatabase,
} from "@/components/utils/database";
import {
  CategoryError,
  planCategoryImport,
  planCategoryMove,
  planCategoryRemoval,
  unorderedCategoryPosition,
  validateCategory,
  type CategoryMove,
  type CategoryRevision,
  type NamedCategory,
  type NamedCategoryInput,
} from "@/components/utils/named-category";

export { categoryImports, sharedCategories } from "@/components/utils/category-schema";

export interface CategoryUsageAdapter {
  key: string;
  inUse(tx: DatabaseTransaction, id: string): Promise<boolean>;
  replace(
    tx: DatabaseTransaction,
    sourceId: string,
    replacement: NamedCategory,
    categories: readonly NamedCategory[],
  ): Promise<void>;
  /** Update references derived from the parent while retaining the category's ID. */
  reparent?(
    tx: DatabaseTransaction,
    previous: NamedCategory,
    next: NamedCategory,
    categories: readonly NamedCategory[],
  ): Promise<void>;
  validateUpdate?(
    tx: DatabaseTransaction,
    previous: NamedCategory,
    next: NamedCategory,
  ): Promise<void>;
}

const usagePrefix = "categories:usage:";
const categoryId = z.uuid();
const categoryRevision = z.object({ id: categoryId, version: z.number().int().positive() });
const deletion = categoryRevision.extend({ replacementId: categoryId.optional() });

/** Acquire before a plugin's own locks. The marker protects assignments if a host omits their adapter. */
export async function lockSharedCategories(tx: DatabaseTransaction, key?: string) {
  await lockPlugin(tx, "categories:manage");
  if (key !== undefined) {
    if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(key)) throw new CategoryError("INVALID");
    await tx
      .insert(pluginLocks)
      .values({ key: usagePrefix + key })
      .onConflictDoNothing();
  }
}

async function requireUsageAdapters(
  tx: DatabaseTransaction,
  adapters: readonly CategoryUsageAdapter[],
) {
  const known = new Set(adapters.map((adapter) => usagePrefix + adapter.key));
  const rows = await tx
    .select({ key: pluginLocks.key })
    .from(pluginLocks)
    .where(like(pluginLocks.key, usagePrefix + "%"));
  if (rows.some((row) => !known.has(row.key))) throw new CategoryError("CATEGORY_IN_USE");
}

async function inUse(
  tx: DatabaseTransaction,
  id: string,
  adapters: readonly CategoryUsageAdapter[],
) {
  for (const adapter of adapters) if (await adapter.inUse(tx, id)) return true;
  return false;
}

async function updateParentReferences(
  tx: DatabaseTransaction,
  previous: NamedCategory,
  next: NamedCategory,
  categories: readonly NamedCategory[],
  adapters: readonly CategoryUsageAdapter[],
) {
  const updatedTree = categories.map((category) => (category.id === next.id ? next : category));
  for (const adapter of adapters) {
    if (adapter.reparent) await adapter.reparent(tx, previous, next, updatedTree);
    else if (await adapter.inUse(tx, next.id)) throw new CategoryError("CATEGORY_IN_USE");
  }
}

export function listSharedCategories(tx: DatabaseTransaction) {
  return tx
    .select()
    .from(sharedCategories)
    .orderBy(asc(sharedCategories.position), asc(sharedCategories.name), asc(sharedCategories.id));
}

/** Trusted transaction entrypoint for authorized plugin commands. */
export async function saveSharedCategory(
  tx: DatabaseTransaction,
  input: NamedCategoryInput,
  current?: CategoryRevision,
  createId?: string,
  adapters: readonly CategoryUsageAdapter[] = [],
  authorize?: () => Promise<void>,
) {
  if (
    !categoryRevision.optional().safeParse(current).success ||
    !categoryId.optional().safeParse(createId).success ||
    (current !== undefined && createId !== undefined)
  )
    throw new CategoryError("INVALID");
  await lockSharedCategories(tx);
  await authorize?.();
  const categories = await listSharedCategories(tx);
  const previous = current && categories.find((c) => c.id === current.id);
  const value = validateCategory(input, categories, current);
  if (previous) {
    const moved = previous.parentId !== value.parentId;
    const lostTranslation = Object.keys(previous.translations).some(
      (locale) => !value.translations[locale],
    );
    if (moved || lostTranslation || (value.nameLocale ?? null) !== previous.nameLocale)
      await requireUsageAdapters(tx, adapters);
    const next = { ...previous, ...value, version: previous.version + 1 };
    for (const adapter of adapters) await adapter.validateUpdate?.(tx, previous, next);
    const [record] = await tx
      .update(sharedCategories)
      .set({
        ...value,
        ...(moved && { position: unorderedCategoryPosition }),
        version: next.version,
      })
      .where(eq(sharedCategories.id, previous.id))
      .returning();
    if (moved) await updateParentReferences(tx, previous, record, categories, adapters);
    return record;
  }
  const [record] = await tx
    .insert(sharedCategories)
    .values({ ...value, id: createId })
    .onConflictDoNothing()
    .returning();
  if (!record) throw new CategoryError("CONFLICT");
  return record;
}

async function moveSharedCategory(
  tx: DatabaseTransaction,
  input: CategoryMove,
  adapters: readonly CategoryUsageAdapter[],
  authorize: () => Promise<void>,
) {
  await lockSharedCategories(tx);
  await authorize();
  const categories = await listSharedCategories(tx);
  const { moved, updates, reparented } = planCategoryMove(categories, input);
  const previous = categories.find((category) => category.id === moved.id)!;
  if (reparented) {
    await requireUsageAdapters(tx, adapters);
    for (const adapter of adapters) await adapter.validateUpdate?.(tx, previous, moved);
  }
  for (const { id, parentId, position, version } of updates) {
    await tx
      .update(sharedCategories)
      .set({ parentId, position, version })
      .where(eq(sharedCategories.id, id));
  }
  if (reparented) await updateParentReferences(tx, previous, moved, categories, adapters);
  return moved;
}

export async function deleteSharedCategory(
  tx: DatabaseTransaction,
  id: string,
  version: number,
  replacementId?: string,
  adapters: readonly CategoryUsageAdapter[] = [],
  authorize?: () => Promise<void>,
) {
  if (!deletion.safeParse({ id, version, replacementId }).success)
    throw new CategoryError("INVALID");
  await lockSharedCategories(tx);
  await authorize?.();
  const plan = planCategoryRemoval(await listSharedCategories(tx), id, version, replacementId);
  await requireUsageAdapters(tx, adapters);
  if (!plan.replacement && (await inUse(tx, id, adapters)))
    throw new CategoryError("CATEGORY_IN_USE");
  for (const child of plan.moved) {
    await tx
      .update(sharedCategories)
      .set({
        parentId: child.parentId,
        name: child.name,
        position: child.position,
        version: child.version,
      })
      .where(eq(sharedCategories.id, child.id));
  }
  if (plan.replacement) {
    for (const adapter of adapters)
      await adapter.replace(tx, id, plan.replacement, plan.categories);
  }
  await tx.delete(sharedCategories).where(eq(sharedCategories.id, id));
}

export function createCategoryService<C>({
  db,
  isStaff,
  adapters,
}: {
  db: PluginDatabase;
  /** Resolve current staff membership; use the supplied transaction for database-backed checks. */
  isStaff: (context: C, db: DatabaseTransaction) => Promise<boolean>;
  adapters: readonly CategoryUsageAdapter[];
}) {
  async function authorize(context: C, connection: DatabaseTransaction = db) {
    if (!(await isStaff(context, connection))) throw new CategoryError("FORBIDDEN");
  }
  return {
    async categories(context: C) {
      await authorize(context);
      return listSharedCategories(db);
    },
    async saveCategory(
      context: C,
      input: NamedCategoryInput,
      current?: CategoryRevision,
      createId?: string,
    ) {
      await authorize(context);
      return db.transaction((tx) =>
        saveSharedCategory(tx, input, current, createId, adapters, () => authorize(context, tx)),
      );
    },
    async moveCategory(context: C, input: CategoryMove) {
      await authorize(context);
      return db.transaction((tx) =>
        moveSharedCategory(tx, input, adapters, () => authorize(context, tx)),
      );
    },
    async deleteCategory(context: C, id: string, version: number, replacementId?: string) {
      await authorize(context);
      return db.transaction((tx) =>
        deleteSharedCategory(tx, id, version, replacementId, adapters, () =>
          authorize(context, tx),
        ),
      );
    },
  };
}

/** Invoke in a reviewed host migration. Remap that source's assignments in this same transaction. */
export async function importCategoryTree(
  tx: DatabaseTransaction,
  source: string,
  categories: readonly NamedCategory[],
  remap?: (tx: DatabaseTransaction, changed: ReadonlyMap<string, string>) => Promise<void>,
) {
  await lockSharedCategories(tx, source);
  const previous = await tx.select().from(categoryImports);
  const priorMappings = new Map(
    previous.filter((row) => row.source === source).map((row) => [row.sourceId, row.categoryId]),
  );
  const { inserted, mapping } = planCategoryImport(
    await listSharedCategories(tx),
    categories,
    priorMappings,
    undefined,
    previous.map((row) => row.categoryId),
  );
  for (const row of inserted) await tx.insert(sharedCategories).values(row);
  for (const [sourceId, categoryId] of mapping) {
    if (!priorMappings.has(sourceId))
      await tx.insert(categoryImports).values({ source, sourceId, categoryId });
  }
  const changed = new Map(
    [...mapping].filter(([from, to]) => from !== to && !priorMappings.has(from)),
  );
  if (changed.size) await remap?.(tx, changed);
  return mapping;
}
