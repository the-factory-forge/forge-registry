import {
  productCategorySelection,
  validateProductCategory,
  ProductsError,
  type ProductCategoriesClient,
  productInputSchema,
  type Product,
  type ProductsClient,
} from "@/components/plugins/products/model";

import { sampleProducts, sampleCategories } from "./products-samples";

const photoFiles = new Map<
  string,
  { name: string; size: number; uploadedAt?: string; url?: string }
>(
  [
    { name: "linen-notebook.jpg", size: 153782 },
    { name: "linen-notebook-open.jpg", size: 99664 },
    { name: "maple-ruler.jpg", size: 109924 },
  ].map((file) => ["/showroom/products/" + file.name, file]),
);
export function previewProductImageDetails(src: string) {
  return photoFiles.get(src);
}
export function previewProductImageUrl(src: string) {
  return photoFiles.get(src)?.url ?? src;
}
export async function uploadPreviewPhoto(file: File) {
  const bitmap = await createImageBitmap(file);
  bitmap.close();
  const src = "/showroom/products/uploads/" + crypto.randomUUID();
  photoFiles.set(src, {
    name: file.name,
    size: file.size,
    uploadedAt: new Date().toISOString(),
    url: URL.createObjectURL(file),
  });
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
  onChange: (snapshot: typeof productsStore & { fail: boolean }) => void,
) {
  let fail = false;
  function notify() {
    onChange({ ...productsStore, fail });
  }
  function commit(next: Product) {
    if (fail) throw new Error("Sample write rejected");
    if (next.slug && productsStore.rows.some((row) => row.id !== next.id && row.slug === next.slug))
      throw Object.assign(new Error("Slug already in use"), { code: "SLUG_TAKEN" });
    if (next.categoryIds)
      next = {
        ...next,
        categoryIds: productCategorySelection(next.categoryIds, productsStore.categories),
      };
    productsStore.rows = [...productsStore.rows.filter((p) => p.id !== next.id), next];
    notify();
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
      if (fail) throw new Error("Sample write rejected");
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
      notify();
      return category;
    },
    async deleteCategory(id, version) {
      if (fail) throw new Error("Sample write rejected");
      if (productsStore.categories.find((c) => c.id === id)?.version !== version)
        throw new ProductsError("CONFLICT");
      if (
        productsStore.categories.some((c) => c.parentId === id) ||
        productsStore.rows.some((p) => p.categoryIds?.includes(id))
      )
        throw new ProductsError("CATEGORY_IN_USE");
      productsStore.categories = productsStore.categories.filter((c) => c.id !== id);
      notify();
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
      if (fail) throw new Error("Sample write rejected");
      productsStore.rows = productsStore.rows.filter((p) => p.id !== id);
      notify();
    },
  };
  return {
    client,
    setFail: (value: boolean) => {
      if (value === fail) return;
      fail = value;
      notify();
    },
  };
}
