import { z } from "zod";

import { publicIdPattern, publicSlugPattern } from "@/components/utils/public-identifier";

const categoryText = z.string().trim();
export type CategoryErrorCode =
  | "INVALID"
  | "CONFLICT"
  | "CATEGORY_IN_USE"
  | "CATEGORY_NAME_TAKEN"
  | "FORBIDDEN"
  | "SLUG_TAKEN";
export class CategoryError extends Error {
  readonly code: CategoryErrorCode;
  constructor(code: CategoryErrorCode) {
    super(code);
    this.code = code;
  }
}
export const categoryLocaleSchema = z
  .string()
  .max(64)
  .regex(/^[a-z]{2,8}(?:-[a-z0-9]{1,8})*$/i);
export const categoryInputSchema = z.object({
  name: categoryText.min(1).max(150),
  nameLocale: categoryLocaleSchema.nullable().optional(),
  translations: z.record(categoryLocaleSchema, categoryText.min(1).max(150)).default({}),
  slugs: z
    .record(
      categoryLocaleSchema,
      z
        .string()
        .max(120)
        .refine((slug) => !slug || publicSlugPattern.test(slug)),
    )
    .optional(),
  parentId: z.uuid().nullable(),
});
export type NamedCategoryInput = z.input<typeof categoryInputSchema>;
export type NamedCategory = z.output<typeof categoryInputSchema> & {
  id: string;
  version: number;
};
export type CategoryRevision = Pick<NamedCategory, "id" | "version">;
export interface CategoriesClient {
  categories(): Promise<NamedCategory[]>;
  saveCategory(
    input: NamedCategoryInput,
    current?: CategoryRevision,
    createId?: string,
  ): Promise<NamedCategory>;
  deleteCategory(id: string, version: number, replacementId?: string): Promise<void>;
}

export function categoryName(category: NamedCategory, locale: string) {
  return category.nameLocale === locale
    ? category.name
    : (category.translations[locale] ?? category.name);
}

export function validateCategory(
  input: NamedCategoryInput,
  categories: readonly NamedCategory[],
  current?: CategoryRevision,
  assigned = false,
  ErrorType: new (code: CategoryErrorCode) => Error = CategoryError,
) {
  const parsed = categoryInputSchema.safeParse(input);
  if (!parsed.success) throw new ErrorType("INVALID");
  const value = parsed.data;
  const previous = current && categories.find((c) => c.id === current.id);
  if (current && (!previous || previous.version !== current.version))
    throw new ErrorType("CONFLICT");
  if (previous && previous.parentId !== value.parentId && assigned)
    throw new ErrorType("CATEGORY_IN_USE");
  if (
    value.parentId &&
    (value.parentId === current?.id ||
      !categories.some((c) => c.id === value.parentId && c.parentId === null) ||
      categories.some((c) => c.parentId === current?.id))
  )
    throw new ErrorType("INVALID");
  if (
    categories.some(
      (c) =>
        c.id !== current?.id &&
        c.parentId === value.parentId &&
        c.name.toLowerCase() === value.name.toLowerCase(),
    )
  )
    throw new ErrorType("CATEGORY_NAME_TAKEN");
  const slugs = value.slugs ?? previous?.slugs;
  for (const [locale, slug] of Object.entries(slugs ?? {})) {
    if (slug && publicIdPattern.test(slug) && slug !== previous?.slugs?.[locale])
      throw new ErrorType("INVALID");
    if (slug && categories.some((c) => c.id !== current?.id && c.slugs?.[locale] === slug))
      throw new ErrorType("SLUG_TAKEN");
  }
  return {
    ...value,
    ...(value.nameLocale === undefined &&
      previous?.nameLocale && { nameLocale: previous.nameLocale }),
    ...(slugs && { slugs }),
  };
}

function availableName(name: string, occupied: (candidate: string) => boolean, max: number) {
  if (!occupied(name)) return name;
  for (let suffix = 1; ; suffix++) {
    const ending = `-${suffix}`;
    const candidate = name.slice(0, max - ending.length).replace(/-$/, "") + ending;
    if (!occupied(candidate)) return candidate;
  }
}

function availableSiblingName(
  category: Pick<NamedCategory, "name" | "parentId">,
  categories: readonly NamedCategory[],
  incomingNames: ReadonlySet<string>,
) {
  const occupied = new Set(
    categories.filter((c) => c.parentId === category.parentId).map((c) => c.name.toLowerCase()),
  );
  return availableName(
    category.name,
    (candidate) => {
      const key = candidate.toLowerCase();
      return occupied.has(key) || (key !== category.name.toLowerCase() && incomingNames.has(key));
    },
    150,
  );
}

export function planCategoryRemoval(
  categories: readonly NamedCategory[],
  id: string,
  version: number,
  replacementId?: string,
) {
  const source = categories.find((c) => c.id === id);
  if (!source || source.version !== version) throw new CategoryError("CONFLICT");
  const children = categories.filter((c) => c.parentId === id);
  const replacement =
    replacementId === undefined ? undefined : categories.find((c) => c.id === replacementId);
  if (
    replacementId !== undefined &&
    (!replacement || replacement.id === id || replacement.parentId === id)
  )
    throw new CategoryError("INVALID");
  if (children.length && !replacement) throw new CategoryError("CATEGORY_IN_USE");
  if (children.length && replacement?.parentId !== null) throw new CategoryError("INVALID");

  const remaining = categories.filter((c) => c.id !== id && c.parentId !== id);
  const moved: NamedCategory[] = [];
  const incomingNames = new Set(children.map((child) => child.name.toLowerCase()));
  for (const child of children) {
    const parentId = replacement!.id;
    const name = availableSiblingName({ name: child.name, parentId }, remaining, incomingNames);
    const updated = { ...child, parentId, name, version: child.version + 1 };
    moved.push(updated);
    remaining.push(updated);
  }
  return { source, replacement, moved, categories: remaining };
}

export function replaceCategorySelection(
  ids: readonly string[],
  sourceId: string,
  replacement: Pick<NamedCategory, "id">,
  categories: readonly Pick<NamedCategory, "id" | "parentId">[],
) {
  const parents = new Map(categories.map((c) => [c.id, c.parentId]));
  const result = new Set<string>();
  for (const currentId of ids) {
    const id = currentId === sourceId ? replacement.id : currentId;
    result.add(id);
    const parentId = parents.get(id);
    if (parentId) result.add(parentId);
  }
  return [...result];
}

const storedCategory = categoryInputSchema.extend({
  id: z.uuid(),
  version: z.number().int().positive(),
});

/** Import a complete legacy tree, preserving the identities of categories from each source. */
export function planCategoryImport(
  existing: readonly NamedCategory[],
  incoming: readonly NamedCategory[],
  priorMappings: ReadonlyMap<string, string>,
  createId: () => string = () => crypto.randomUUID(),
  reservedIds: Iterable<string> = [],
) {
  const parsed = z.array(storedCategory).safeParse(incoming);
  if (!parsed.success) throw new CategoryError("INVALID");
  const inputIds = new Set(incoming.map((c) => c.id));
  if (inputIds.size !== incoming.length) throw new CategoryError("INVALID");
  const occupiedIds = new Set([
    ...existing.map((c) => c.id),
    ...priorMappings.values(),
    ...reservedIds,
  ]);
  // Reserve the batch's original names and slugs before allocating suffixes.
  const names = new Map<string | null, Set<string>>();
  const slugsByLocale = new Map<string, Set<string>>();
  for (const row of parsed.data) {
    if (!names.has(row.parentId)) names.set(row.parentId, new Set());
    names.get(row.parentId)!.add(row.name.toLowerCase());
    for (const [locale, slug] of Object.entries(row.slugs ?? {})) {
      if (!slugsByLocale.has(locale)) slugsByLocale.set(locale, new Set());
      slugsByLocale.get(locale)!.add(slug);
    }
  }
  const mapping = new Map(priorMappings);
  const categories = [...existing];
  const inserted: NamedCategory[] = [];
  const sorted = parsed.data.sort(
    (a, b) => Number(!!a.parentId) - Number(!!b.parentId) || a.id.localeCompare(b.id),
  );
  for (const row of sorted) {
    if (mapping.has(row.id)) continue;
    const parentId = row.parentId && mapping.get(row.parentId);
    if (
      parentId === undefined ||
      (parentId && !categories.some((c) => c.id === parentId && c.parentId === null))
    )
      throw new CategoryError("INVALID");
    let id = row.id;
    if (occupiedIds.has(id)) {
      do {
        id = createId();
      } while (inputIds.has(id) || occupiedIds.has(id));
    }
    const name = availableSiblingName(
      { name: row.name, parentId },
      categories,
      names.get(row.parentId)!,
    );
    const slugs = Object.fromEntries(
      Object.entries(row.slugs ?? {}).map(([locale, slug]) => [
        locale,
        slug &&
          availableName(
            slug,
            (candidate) =>
              categories.some((c) => c.slugs?.[locale] === candidate) ||
              (candidate !== slug && slugsByLocale.get(locale)!.has(candidate)),
            120,
          ),
      ]),
    );
    const copy = { ...row, id, parentId, name, ...(row.slugs && { slugs }) };
    occupiedIds.add(id);
    categories.push(copy);
    inserted.push(copy);
    mapping.set(row.id, id);
  }
  return { inserted, mapping };
}
