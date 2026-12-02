import {
  productCategorySelection,
  validateProductCategory,
  ProductsError,
  type ProductCategory,
  type ProductCategoriesClient,
  productInputSchema,
  type Product,
  type ProductsClient,
} from "@/components/plugins/products/model";

import { sampleProducts, sampleCategories } from "./products-samples";

const uploadedPhotos = new Map<string, string>();
export function previewProductImageUrl(src: string) {
  return uploadedPhotos.get(src) ?? src;
}
export async function uploadPreviewPhoto(file: File) {
  const bitmap = await createImageBitmap(file);
  bitmap.close();
  const src = "/showroom/products/uploads/" + crypto.randomUUID();
  uploadedPhotos.set(src, URL.createObjectURL(file));
  return src;
}

const browserStore = { rows: sampleProducts, categories: sampleCategories };
export function getProductsPreviewStore() {
  return typeof window === "undefined"
    ? { rows: sampleProducts, categories: sampleCategories }
    : browserStore;
}

export type PreviewClient = Pick<ProductsClient, "create" | "save" | "setPublished" | "delete"> &
  Pick<ProductCategoriesClient, "saveCategory" | "deleteCategory">;

export function createProductsPreviewActions(
  productsStore: ReturnType<typeof getProductsPreviewStore>,
  setProducts: (rows: Product[]) => void,
  setCategories: (categories: ProductCategory[]) => void,
  setFail: (fail: boolean) => void,
) {
  let reject = false;
  function commit(next: Product) {
    if (reject) throw new Error("Sample write rejected");
    if (next.slug && productsStore.rows.some((row) => row.id !== next.id && row.slug === next.slug))
      throw Object.assign(new Error("Slug already in use"), { code: "SLUG_TAKEN" });
    if (next.categoryIds)
      next = {
        ...next,
        categoryIds: productCategorySelection(next.categoryIds, productsStore.categories),
      };
    productsStore.rows = [...productsStore.rows.filter((p) => p.id !== next.id), next];
    setProducts(productsStore.rows);
    return next;
  }
  function current(id: string, version: number) {
    const row = productsStore.rows.find((p) => p.id === id);
    if (row?.version !== version)
      throw Object.assign(new Error("Product changed"), { code: "CONFLICT" });
    return row;
  }
  const client: PreviewClient = {
    async saveCategory(input, current) {
      if (reject) throw new Error("Sample write rejected");
      const assigned =
        !!current && productsStore.rows.some((p) => p.categoryIds?.includes(current.id));
      const value = validateProductCategory(input, productsStore.categories, current, assigned);
      const category = {
        ...value,
        id: current?.id ?? crypto.randomUUID(),
        version: (current?.version ?? 0) + 1,
      };
      productsStore.categories = [
        ...productsStore.categories.filter((c) => c.id !== category.id),
        category,
      ];
      setCategories(productsStore.categories);
      return category;
    },
    async deleteCategory(id, version) {
      if (reject) throw new Error("Sample write rejected");
      if (productsStore.categories.find((c) => c.id === id)?.version !== version)
        throw new ProductsError("CONFLICT");
      if (
        productsStore.categories.some((c) => c.parentId === id) ||
        productsStore.rows.some((p) => p.categoryIds?.includes(id))
      )
        throw new ProductsError("CATEGORY_IN_USE");
      productsStore.categories = productsStore.categories.filter((c) => c.id !== id);
      setCategories(productsStore.categories);
    },
    async create(input, createId = crypto.randomUUID()) {
      if (productsStore.rows.some((p) => p.id === createId))
        throw new Error("Product ID already exists");
      return commit({
        ...productInputSchema.parse(input),
        id: createId,
        version: 1,
        published: false,
      });
    },
    async save(id, version, input) {
      return commit({
        ...current(id, version),
        ...productInputSchema.parse(input),
        version: version + 1,
      });
    },
    async setPublished(id, version, published) {
      return commit({ ...current(id, version), published, version: version + 1 });
    },
    async delete(id, version) {
      current(id, version);
      if (reject) throw new Error("Sample write rejected");
      productsStore.rows = productsStore.rows.filter((p) => p.id !== id);
      setProducts(productsStore.rows);
    },
  };
  return {
    client,
    setFail: (value: boolean) => {
      reject = value;
      setFail(value);
    },
  };
}
