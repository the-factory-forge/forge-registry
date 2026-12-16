import { asBlogCategory, replaceBlogCategory } from "@/components/plugins/blogs/model";
import type { BlogArticle, BlogCategory } from "@/components/plugins/blogs/types";
import { blogPagePost } from "@/components/plugins/blogs/utils";
import {
  CategoryError,
  planCategoryMove,
  planCategoryRemoval,
  replaceCategorySelection,
  validateCategory,
  type CategoryMove,
  type CategoryRevision,
  type NamedCategory,
  type NamedCategoryInput,
} from "@/components/utils/named-category";

import { createBlogsMock } from "./blogs/blogs-mock";
import { changeTimeData, readPreviewData, sampleSelection } from "./preview-category-data";
import { getProductsPreviewStore } from "./products/products-store";

export function createSharedBlogsMock(readData = readPreviewData) {
  const initial = readData();
  return createBlogsMock({
    sampleSelection: (ids) => sampleSelection(ids, initial),
    categories: () => readData().categories.map((c) => asBlogCategory(c, "en")),
    save: async ({ id, version, parentId, translations, createId }) => {
      const nameLocale = translations.en?.name
        ? "en"
        : Object.keys(translations).find((locale) => translations[locale].name);
      if (!nameLocale) throw new CategoryError("INVALID");
      const category = await savePreviewCategory(
        {
          name: translations[nameLocale].name,
          nameLocale,
          translations: Object.fromEntries(
            Object.entries(translations)
              .filter(([, text]) => text.name)
              .map(([locale, text]) => [locale, text.name]),
          ),
          slugs: Object.fromEntries(
            Object.entries(translations).map(([locale, text]) => [locale, text.slug]),
          ),
          parentId,
        },
        id && version ? { id, version } : undefined,
        createId,
      );
      return asBlogCategory(category, "en");
    },
    remove: async ({ id, version }) => removePreviewCategory(id, version),
  });
}
let browserBlogs: ReturnType<typeof createSharedBlogsMock> | undefined;
export function getShowroomBlogsMock() {
  return typeof window === "undefined"
    ? createSharedBlogsMock()
    : (browserBlogs ??= createSharedBlogsMock());
}
function blogUses(article: BlogArticle, id: string) {
  return (
    article.shared.categoryIds.includes(id) ||
    Object.values(article.translations).some(
      (t) => t.shared?.categoryIds.includes(id) || t.published?.shared.categoryIds.includes(id),
    )
  );
}
function assigned(id: string, data: ReturnType<typeof readPreviewData>) {
  return (
    data.entries.some((e) => e.categoryIds?.includes(id)) ||
    getProductsPreviewStore().rows.some((p) => p.categoryIds?.includes(id)) ||
    getShowroomBlogsMock()
      .all()
      .some((a) => blogUses(a, id))
  );
}

function planReferenceUpdates(
  id: string,
  replacement: NamedCategory,
  categories: NamedCategory[],
  previousParentId?: string | null,
) {
  const products = getProductsPreviewStore();
  const blogs = getShowroomBlogsMock();
  const rows = products.rows.map((p) =>
    p.categoryIds?.includes(id)
      ? {
          ...p,
          categoryIds: replaceCategorySelection(
            p.categoryIds,
            id,
            replacement,
            categories,
            previousParentId,
          ),
          version: p.version + 1,
        }
      : p,
  );
  const tree = categories.map((c) => asBlogCategory(c, "en"));
  const target = asBlogCategory(replacement, "en");
  const articles = blogs
    .all()
    .map((a) => replaceBlogCategory(a, id, target, tree, previousParentId));
  return () => {
    products.rows = rows;
    blogs.replaceArticles(articles);
  };
}

export async function savePreviewCategory(
  input: NamedCategoryInput,
  current?: CategoryRevision,
  createId?: string,
) {
  const { saved, updateReferences } = changeTimeData((data) => {
    const fields = validateCategory(input, data.categories, current);
    const previous = data.categories.find((c) => c.id === current?.id);
    const id = previous?.id ?? createId ?? crypto.randomUUID();
    if (!previous && data.categories.some((c) => c.id === id)) throw new CategoryError("CONFLICT");
    const saved = {
      ...fields,
      id,
      version: (previous?.version ?? 0) + 1,
      position: previous?.parentId === fields.parentId ? previous.position : undefined,
    };
    if (previous) {
      const old = asBlogCategory(previous, "en");
      const next = asBlogCategory(saved, "en");
      const removed = Object.keys(old.translations).filter((locale) => !next.translations[locale]);
      if (
        removed.length &&
        getShowroomBlogsMock()
          .all()
          .some((a) =>
            removed.some((locale) =>
              a.translations[locale]?.published?.shared.categoryIds.includes(id),
            ),
          )
      )
        throw new CategoryError("CATEGORY_IN_USE");
    }
    if (previous) data.categories = data.categories.map((c) => (c.id === id ? saved : c));
    else data.categories.push(saved);
    const updateReferences =
      previous && previous.parentId !== saved.parentId
        ? planReferenceUpdates(id, saved, data.categories, previous.parentId)
        : undefined;
    return { saved, updateReferences };
  });
  updateReferences?.();
  return saved;
}

export async function movePreviewCategory(input: CategoryMove) {
  const { moved, updateReferences } = changeTimeData((data) => {
    const { moved, updates, reparented } = planCategoryMove(data.categories, input);
    const previous = data.categories.find((category) => category.id === moved.id)!;
    const positions = new Map(updates.map((category) => [category.id, category]));
    data.categories = data.categories.map((category) => positions.get(category.id) ?? category);
    const updateReferences = reparented
      ? planReferenceUpdates(moved.id, moved, data.categories, previous.parentId)
      : undefined;
    return { moved, updateReferences };
  });
  updateReferences?.();
  return moved;
}

export async function removePreviewCategory(id: string, version: number, replacementId?: string) {
  const updateReferences = changeTimeData((data) => {
    const { categories, replacement } = planCategoryRemoval(
      data.categories,
      id,
      version,
      replacementId,
    );
    if (!replacement && assigned(id, data)) throw new CategoryError("CATEGORY_IN_USE");
    const updateReferences = replacement && planReferenceUpdates(id, replacement, categories);
    data.categories = categories;
    if (replacement)
      for (const entry of data.entries)
        if (entry.categoryIds?.includes(id))
          entry.categoryIds = [
            ...new Set(entry.categoryIds.map((value) => (value === id ? replacement.id : value))),
          ].sort();
    for (const [seedId, currentId] of Object.entries(data.sampleCategoryIds ?? {})) {
      if (currentId === id) data.sampleCategoryIds![seedId] = replacement?.id ?? null;
    }
    return updateReferences;
  });
  updateReferences?.();
}

export function visibleBlogCategories(
  articles: BlogArticle[],
  categories: BlogCategory[],
  locale: string,
  staff: boolean,
) {
  const ids = new Set(
    articles.flatMap((article) => blogPagePost(article, locale, staff)?.shared.categoryIds ?? []),
  );
  return categories.filter((category) => ids.has(category.id));
}
