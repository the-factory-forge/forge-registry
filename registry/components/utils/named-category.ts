import { z } from "zod";
const categoryText = z.string().trim();
export type CategoryErrorCode = "INVALID" | "CONFLICT" | "CATEGORY_IN_USE" | "CATEGORY_NAME_TAKEN";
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
  translations: z.record(categoryLocaleSchema, categoryText.min(1).max(150)).default({}),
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
  saveCategory(input: NamedCategoryInput, current?: CategoryRevision): Promise<NamedCategory>;
  deleteCategory(id: string, version: number): Promise<void>;
}

export function categoryName(category: NamedCategory, locale: string) {
  return category.translations[locale] ?? category.name;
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
  return value;
}
