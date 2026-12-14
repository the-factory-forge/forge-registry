import { and, asc, desc, eq, gt, isNull, exists, inArray, notInArray } from "drizzle-orm";
import { z } from "zod";

import {
  catalogProduct,
  defaultProductSort,
  productCatalogSearchLimit,
  productInputSchema,
  productLocaleSchema,
  productCategorySelection,
  ProductsError,
  type ProductCategoriesClient,
  type ProductInput,
  productSortFields,
  productStatuses,
  type CatalogProduct,
  type ProductPage,
  type ProductPageQuery,
  type ProductsClient,
} from "@/components/plugins/products/model";
import {
  products,
  productCategories,
  productCategoryAssignments as assignments,
} from "@/components/plugins/products/server/schema";
import {
  deleteSharedCategory,
  importCategoryTree,
  listSharedCategories,
  lockSharedCategories,
  saveSharedCategory,
  type CategoryUsageAdapter,
} from "@/components/utils/category-storage.server";
import {
  matchesPattern,
  containsPattern,
  isUniqueViolation,
  directoryQuerySchema,
  type PluginDatabase,
  type DatabaseTransaction,
} from "@/components/utils/database";
import { CategoryError, type NamedCategory } from "@/components/utils/named-category";
import { resolvePublicIdentifier } from "@/components/utils/public-identifier";

export { ProductsError } from "@/components/plugins/products/model";

export type ProductAction = "read" | "create" | "edit" | "publish" | "delete" | "manageCategories";
export interface ProductsServiceOptions<Context> {
  db: PluginDatabase;
  categoryAdapters?: readonly CategoryUsageAdapter[];
  authorize: (context: Context, action: ProductAction) => Promise<boolean>;
}

function handleWriteError(error: unknown): never {
  if (isUniqueViolation(error)) throw new ProductsError("SLUG_TAKEN");
  throw error;
}

const pageQuery = directoryQuerySchema.pick({ cursor: true, pageSize: true });
const staffQuery = directoryQuerySchema.extend({
  status: z.enum(productStatuses).optional(),
  sort: z
    .object({ field: z.enum(productSortFields), direction: z.enum(["asc", "desc"]) })
    .default(defaultProductSort),
});
const idSchema = z.uuid();
const versionSchema = z.number().int().positive();

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new ProductsError("INVALID");
  return result.data;
}

function page<T>(rows: T[], offset: number, size: number): ProductPage<T> {
  return {
    items: rows.slice(0, size),
    nextCursor: rows.length > size ? String(offset + size) : null,
  };
}

const catalogFields = {
  id: products.id,
  slug: products.slug,
  name: products.name,
  description: products.description,
  characteristics: products.characteristics,
  priceMinor: products.priceMinor,
  media: products.media,
};
const translatedFields = { ...catalogFields, translations: products.translations };
const staffFields = {
  ...translatedFields,
  published: products.published,
  version: products.version,
};

function collectProducts<T extends { id: string }>(
  rows: { product: T; categoryId: string | null }[],
) {
  const byId = new Map<string, T & { categoryIds: string[] }>();
  for (const { product, categoryId } of rows) {
    let item = byId.get(product.id);
    if (!item) {
      item = { ...product, categoryIds: [] };
      byId.set(product.id, item);
    }
    if (categoryId) item.categoryIds.push(categoryId);
  }
  return [...byId.values()];
}

async function assignedProduct<T extends { id: string }>(tx: DatabaseTransaction, product: T) {
  const rows = await tx
    .select({ id: assignments.categoryId })
    .from(assignments)
    .where(eq(assignments.productId, product.id));
  return { ...product, categoryIds: rows.map((row) => row.id) };
}

/** Run inside the host's migration transaction after releasing the legacy assignment foreign key. */
export function importProductCategories(
  tx: DatabaseTransaction,
  legacyRows: readonly NamedCategory[],
) {
  return importCategoryTree(tx, "products", legacyRows, async (tx, changed) => {
    for (const [from, to] of changed) {
      await tx.update(assignments).set({ categoryId: to }).where(eq(assignments.categoryId, from));
    }
  });
}

async function updateProductCategoryAssignments(
  tx: DatabaseTransaction,
  sourceId: string,
  replacement: NamedCategory,
  previousParentId?: string | null,
) {
  const replacing = sourceId !== replacement.id;
  const categoryIds = replacement.parentId ? [replacement.parentId] : [];
  if (replacing) categoryIds.push(replacement.id);
  let cursor: string | undefined;
  for (;;) {
    const batch = await tx
      .select({ id: products.id, version: products.version })
      .from(products)
      .innerJoin(assignments, eq(products.id, assignments.productId))
      .where(
        and(eq(assignments.categoryId, sourceId), cursor ? gt(products.id, cursor) : undefined),
      )
      .orderBy(products.id)
      .limit(250);
    if (!batch.length) return;

    const idsByVersion = new Map<number, string[]>();
    for (const { id, version } of batch) {
      const ids = idsByVersion.get(version);
      if (ids) ids.push(id);
      else idsByVersion.set(version, [id]);
    }
    for (const [version, ids] of idsByVersion) {
      await tx
        .update(products)
        .set({ version: version + 1 })
        .where(inArray(products.id, ids));
    }
    const productIds = batch.map((row) => row.id);
    if (categoryIds.length)
      await tx
        .insert(assignments)
        .values(
          productIds.flatMap((productId) =>
            categoryIds.map((categoryId) => ({ productId, categoryId })),
          ),
        )
        .onConflictDoNothing();
    if (replacing)
      await tx
        .delete(assignments)
        .where(
          and(eq(assignments.categoryId, sourceId), inArray(assignments.productId, productIds)),
        );
    if (previousParentId) {
      const remainingChildren = tx
        .select({ productId: assignments.productId })
        .from(assignments)
        .innerJoin(productCategories, eq(assignments.categoryId, productCategories.id))
        .where(
          and(
            eq(productCategories.parentId, previousParentId),
            inArray(assignments.productId, productIds),
          ),
        );
      await tx
        .delete(assignments)
        .where(
          and(
            eq(assignments.categoryId, previousParentId),
            inArray(assignments.productId, productIds),
            notInArray(assignments.productId, remainingChildren),
          ),
        );
    }
    cursor = batch.at(-1)!.id;
  }
}

export const productCategoryUsage: CategoryUsageAdapter = {
  key: "products",
  async inUse(tx, id) {
    const rows = await tx
      .select({ id: assignments.productId })
      .from(assignments)
      .where(eq(assignments.categoryId, id))
      .limit(1);
    return rows.length > 0;
  },
  replace(tx, sourceId, replacement) {
    return updateProductCategoryAssignments(tx, sourceId, replacement);
  },
  reparent(tx, previous, next) {
    return updateProductCategoryAssignments(tx, previous.id, next, previous.parentId);
  },
};

function productCategoryError(error: unknown): never {
  if (error instanceof CategoryError) throw new ProductsError(error.code);
  throw error;
}

export function createProductsService<Context>({
  db,
  authorize,
  categoryAdapters = [productCategoryUsage],
}: ProductsServiceOptions<Context>) {
  async function requireAccess(context: Context, action: ProductAction) {
    if (!(await authorize(context, action))) throw new ProductsError("FORBIDDEN");
  }

  async function update(
    tx: DatabaseTransaction,
    id: string,
    version: number,
    values: Partial<z.output<typeof productInputSchema>> | { published: boolean },
  ) {
    const [row] = await tx
      .update(products)
      .set({ ...values, version: parse(versionSchema, version) + 1 })
      .where(and(eq(products.id, parse(idSchema, id)), eq(products.version, version)))
      .returning(staffFields)
      .catch(handleWriteError);
    if (!row) throw new ProductsError("CONFLICT");
    return row;
  }

  const publicRows = () =>
    db
      .select({ product: translatedFields, categoryId: assignments.categoryId })
      .from(products)
      .leftJoin(assignments, eq(assignments.productId, products.id));
  const staffRows = () =>
    db
      .select({ product: staffFields, categoryId: assignments.categoryId })
      .from(products)
      .leftJoin(assignments, eq(assignments.productId, products.id));

  async function writeProduct(
    input: ProductInput,
    current?: { id: string; version: number },
    createId?: string,
  ) {
    const { categoryIds, ...values } = parse(productInputSchema, input);
    return db.transaction(async (tx) => {
      await lockSharedCategories(tx, "products");
      const selected = categoryIds?.length
        ? productCategorySelection(
            categoryIds,
            await tx
              .select({ id: productCategories.id, parentId: productCategories.parentId })
              .from(productCategories)
              .where(inArray(productCategories.id, categoryIds))
              .orderBy(asc(productCategories.id)),
          )
        : categoryIds;
      const row = current
        ? await update(tx, current.id, current.version, values)
        : (
            await tx
              .insert(products)
              .values({ ...values, id: createId })
              .onConflictDoNothing({ target: products.id })
              .returning(staffFields)
              .catch(handleWriteError)
          )[0];
      if (!row) throw new ProductsError("CONFLICT");
      if (selected === undefined)
        return current ? assignedProduct(tx, row) : { ...row, categoryIds: [] };
      if (current) await tx.delete(assignments).where(eq(assignments.productId, row.id));
      if (selected.length)
        await tx
          .insert(assignments)
          .values(selected.map((categoryId) => ({ productId: row.id, categoryId })));
      return { ...row, categoryIds: selected };
    });
  }

  return {
    async publicList(
      query: ProductPageQuery & { locale?: string; categoryId?: string; search?: string } = {},
    ): Promise<ProductPage<CatalogProduct>> {
      const { cursor, pageSize, locale, categoryId, search } = parse(
        pageQuery.extend({
          locale: productLocaleSchema.optional(),
          categoryId: idSchema.optional(),
          search: z.string().trim().max(productCatalogSearchLimit).default(""),
        }),
        query,
      );
      const [visibleCategory] = categoryId
        ? await db
            .select({ id: assignments.categoryId })
            .from(assignments)
            .innerJoin(products, eq(products.id, assignments.productId))
            .where(and(eq(products.published, true), eq(assignments.categoryId, categoryId)))
            .limit(1)
        : [];
      const order = [asc(products.sortName), asc(products.id)];
      const scope = and(
        eq(products.published, true),
        visibleCategory
          ? exists(
              db
                .select({ id: assignments.productId })
                .from(assignments)
                .where(
                  and(
                    eq(assignments.categoryId, visibleCategory.id),
                    eq(assignments.productId, products.id),
                  ),
                ),
            )
          : undefined,
      );

      let localizedIds: string[] | undefined;
      if (search && locale) {
        // Localized names live in JSON. Scan bounded batches before paging matches.
        localizedIds = [];
        const term = search.toLowerCase();
        const batchSize = 100;
        let skipped = 0;
        for (let offset = 0; localizedIds.length <= pageSize; offset += batchSize) {
          const candidates = await db
            .select({ id: products.id, name: products.name, translations: products.translations })
            .from(products)
            .where(scope)
            .orderBy(...order)
            .offset(offset)
            .limit(batchSize);
          for (const candidate of candidates) {
            const name = candidate.translations[locale]?.name ?? candidate.name;
            if (!name.toLowerCase().includes(term)) continue;
            if (skipped < cursor) {
              skipped++;
              continue;
            }
            localizedIds.push(candidate.id);
            if (localizedIds.length > pageSize) break;
          }
          if (candidates.length < batchSize) break;
        }
      }

      // Page product IDs first so multiple assignments never consume extra places.
      const ids =
        localizedIds ??
        db
          .select({ id: products.id })
          .from(products)
          .where(
            and(scope, search ? matchesPattern(products.name, containsPattern(search)) : undefined),
          )
          .orderBy(...order)
          .offset(cursor)
          .limit(pageSize + 1);
      const rows = await publicRows()
        .where(and(localizedIds ? scope : undefined, inArray(products.id, ids)))
        .orderBy(...order);
      return page(
        collectProducts(rows).map((row) => catalogProduct(row, locale)),
        cursor,
        pageSize,
      );
    },
    publicCategories() {
      return db
        .select()
        .from(productCategories)
        .where(
          exists(
            db
              .select({ id: assignments.productId })
              .from(assignments)
              .innerJoin(products, eq(products.id, assignments.productId))
              .where(
                and(eq(assignments.categoryId, productCategories.id), eq(products.published, true)),
              ),
          ),
        )
        .orderBy(asc(productCategories.name), asc(productCategories.id));
    },
    async publicGet(identifier: string, locale?: string): Promise<CatalogProduct> {
      const language = parse(productLocaleSchema.optional(), locale);
      if (typeof identifier !== "string" || identifier.length > 200)
        throw new ProductsError("NOT_FOUND");
      const row = await resolvePublicIdentifier(identifier, async (field, value) => {
        const rows = await publicRows().where(
          and(eq(products.published, true), eq(products[field], value)),
        );
        return collectProducts(rows)[0];
      });
      if (!row) throw new ProductsError("NOT_FOUND");
      return catalogProduct(row, language);
    },
    client(context: Context): ProductsClient & ProductCategoriesClient {
      return {
        async list(query = {}) {
          await requireAccess(context, "read");
          const { search, cursor, pageSize, sort, status } = parse(staffQuery, query);
          const column = sort.field === "name" ? products.sortName : products[sort.field];
          const order = [
            ...(sort.field === "priceMinor" ? [asc(isNull(products.priceMinor))] : []),
            sort.direction === "asc" ? asc(column) : desc(column),
            asc(products.id),
          ];
          const ids = db
            .select({ id: products.id })
            .from(products)
            .where(
              and(
                search ? matchesPattern(products.name, containsPattern(search)) : undefined,
                status ? eq(products.published, status === "published") : undefined,
              ),
            )
            .orderBy(...order)
            .offset(cursor)
            .limit(pageSize + 1);
          const rows = await staffRows()
            .where(inArray(products.id, ids))
            .orderBy(...order);
          return page(collectProducts(rows), cursor, pageSize);
        },
        async get(id) {
          await requireAccess(context, "read");
          const rows = await staffRows().where(eq(products.id, parse(idSchema, id)));
          const [row] = collectProducts(rows);
          if (!row) throw new ProductsError("NOT_FOUND");
          return row;
        },
        async create(input, createId) {
          await requireAccess(context, "create");
          return writeProduct(input, undefined, parse(idSchema.optional(), createId));
        },
        async save(id, version, input) {
          await requireAccess(context, "edit");
          return writeProduct(input, { id, version });
        },
        async setPublished(id, version, published) {
          await requireAccess(context, "publish");
          return db.transaction(async (tx) =>
            assignedProduct(
              tx,
              await update(tx, id, version, { published: parse(z.boolean(), published) }),
            ),
          );
        },
        async categories() {
          await requireAccess(context, "read");
          return listSharedCategories(db);
        },
        async saveCategory(input, current) {
          await requireAccess(context, "manageCategories");
          return db
            .transaction((tx) =>
              saveSharedCategory(tx, input, current, undefined, categoryAdapters),
            )
            .catch(productCategoryError);
        },
        async deleteCategory(id, version, replacementId) {
          await requireAccess(context, "manageCategories");
          await db
            .transaction((tx) =>
              deleteSharedCategory(tx, id, version, replacementId, categoryAdapters),
            )
            .catch(productCategoryError);
        },
        async delete(id, version) {
          await requireAccess(context, "delete");
          const [row] = await db
            .delete(products)
            .where(
              and(
                eq(products.id, parse(idSchema, id)),
                eq(products.version, parse(versionSchema, version)),
              ),
            )
            .returning({ id: products.id });
          if (!row) throw new ProductsError("CONFLICT");
        },
      };
    },
  };
}
