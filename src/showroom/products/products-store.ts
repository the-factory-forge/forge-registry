import {
  productCategorySelection,
  productInputSchema,
  type Product,
  type ProductsClient,
} from "@/components/plugins/products/model";

import { readPreviewData, sampleSelection } from "../preview-category-data";
import { sampleProducts } from "./products-samples";

function makeStore() {
  const data = readPreviewData();
  return {
    rows: sampleProducts.map<Product>((p) => ({
      ...p,
      categoryIds: sampleSelection(p.categoryIds ?? [], data),
    })),
    get categories() {
      return readPreviewData().categories;
    },
  };
}
let browserStore: ReturnType<typeof makeStore> | undefined;
export function getProductsPreviewStore() {
  return typeof window === "undefined" ? makeStore() : (browserStore ??= makeStore());
}

export type PreviewClient = Pick<ProductsClient, "create" | "save" | "setPublished" | "delete">;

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
