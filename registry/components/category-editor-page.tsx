"use client";
import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
  type Ref,
} from "react";

import { ActionToastProvider, useActionToast } from "@/components/action-toast";
import { Button } from "@/components/buttons";
import {
  CategoryEditorForm,
  CategoryLanguageFields,
  CategoryManager,
  categoryInputClass,
} from "@/components/category-manager";
import type { LinkProps } from "@/components/link";
import { NativeSelect } from "@/components/native-select";
import { RecordDeleteButton, useRecordDeletion } from "@/components/record-deletion";
import { ErrorBadge } from "@/components/status";
import {
  categoryName,
  type CategoriesClient,
  type NamedCategory,
  type NamedCategoryInput,
} from "@/components/utils/named-category";
import { useMutationAction } from "@/components/utils/use-optimistic-action";

export const categoryEditorLabels = {
  back: "Back",
  cancel: "Cancel",
  categories: "Categories",
  categoryConflict: "This category has changed. Reopen it to review the latest version.",
  categoryDeleteError:
    "Could not delete. Check that the category is empty and unused, then try again.",
  categoryDeleted: "Category deleted.",
  categoryInUse: "This category is in use. Remove its assignments before moving it.",
  categoryNameTaken: "This name is already used under the same parent.",
  categorySaved: "Category saved.",
  close: "Close",
  confirmDelete: "Delete",
  createAction: "Create",
  deleteCategory: "Delete category",
  deleteDescription: (name: string) => `Permanently delete “${name}”?`,
  deleting: "Deleting…",
  editCategory: "Edit category",
  mainCategory: "Main category",
  name: "Name",
  newCategory: "New category",
  noCategories: "No categories yet.",
  parentCategory: "Parent category",
  save: "Save",
  saveError: "Could not save. Your changes are still here. Try again.",
};
export interface CategoryEditorPageProps {
  categories: readonly NamedCategory[];
  locale?: string;
  /** The first language is the primary name and fallback. */
  locales: readonly { code: string; name: string }[];
  labels?: Partial<typeof categoryEditorLabels>;
  backHref: string;
  linkComponent?: ComponentType<LinkProps>;
  className?: string;
  /** Supply callbacks that update host data only to authorized category managers. */
  onSave?: CategoriesClient["saveCategory"];
  onDelete?: CategoriesClient["deleteCategory"];
}

export function CategoryEditorPage(props: CategoryEditorPageProps) {
  return (
    <ActionToastProvider closeLabel={props.labels?.close}>
      <Categories {...props} />
    </ActionToastProvider>
  );
}

function Categories({
  categories,
  locale = "en",
  locales,
  backHref,
  linkComponent,
  className,
  labels: overrides,
  onSave,
  onDelete,
}: CategoryEditorPageProps) {
  const labels = { ...categoryEditorLabels, ...overrides };
  const [editor, setEditor] = useState<{ key: number; category?: NamedCategory }>({ key: 0 });
  const current = editor.category;
  const notify = useActionToast();
  const save = useMutationAction(useMemo(() => ({ onSave, editor }), [onSave, editor]));
  function select(category?: NamedCategory) {
    setEditor(({ key }) => ({ key: key + 1, category }));
  }
  const root = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    if (editor.key) heading.current?.focus();
  }, [editor.key]);
  const deletion = useRecordDeletion({
    items: categories,
    getName: (c) => categoryName(c, locale),
    onDelete:
      onDelete &&
      (async (id) => {
        const category = categories.find((c) => c.id === id);
        if (!category) return;
        await onDelete(id, category.version);
        select();
      }),
    label: labels.deleteCategory,
    returnFocus: root,
    disabled: save.pending,
    labels: {
      deleteDescription: labels.deleteDescription,
      cancel: labels.cancel,
      close: labels.close,
      confirmDelete: labels.confirmDelete,
      pending: labels.deleting,
      deleted: labels.categoryDeleted,
      actionError: labels.categoryDeleteError,
    },
  });
  const pending = save.pending || deletion.pending;
  const selectCurrent = (id: string) => {
    if (current?.id !== id) select(deletion.items.find((category) => category.id === id));
  };
  return (
    <CategoryManager
      rootRef={root}
      className={className}
      categories={deletion.items.map((category) => ({
        id: category.id,
        parentId: category.parentId,
        name: categoryName(category, locale),
      }))}
      selectedId={current?.id}
      onSelect={selectCurrent}
      title={labels.categories}
      backLabel={labels.back}
      backHref={backHref}
      linkComponent={linkComponent}
      onCreate={onSave ? () => select() : undefined}
      createLabel={labels.createAction}
      emptyLabel={labels.noCategories}
      disabled={pending}
    >
      {(current || onSave) && (
        <NamedCategoryEditor
          key={editor.key}
          {...{ current, categories, locales, labels, pending }}
          headingRef={heading}
          error={save.error}
          onCancel={() => select()}
          onSave={
            onSave &&
            ((input) =>
              void save.run(
                () => onSave(input, current && { id: current.id, version: current.version }),
                (result) => {
                  notify(labels.categorySaved);
                  select(result);
                },
              ))
          }
          actions={
            current &&
            onDelete && (
              <RecordDeleteButton
                disabled={
                  pending || categories.some((category) => category.parentId === current.id)
                }
                label={labels.deleteCategory}
                onClick={(event) => deletion.open(current.id, event.currentTarget)}
              />
            )
          }
        />
      )}
      {deletion.dialog}
    </CategoryManager>
  );
}

function NamedCategoryEditor({
  current,
  categories,
  locales,
  labels,
  pending,
  error,
  onSave,
  onCancel,
  actions,
  headingRef,
}: {
  current?: NamedCategory;
  categories: readonly NamedCategory[];
  locales: CategoryEditorPageProps["locales"];
  labels: typeof categoryEditorLabels;
  pending: boolean;
  error: unknown;
  onSave?: (input: NamedCategoryInput) => void;
  onCancel: () => void;
  actions?: ReactNode;
  headingRef: Ref<HTMLHeadingElement>;
}) {
  const [name, setName] = useState(current?.name ?? "");
  const [translations, setTranslations] = useState(current?.translations ?? {});
  const [parentId, setParentId] = useState(current?.parentId ?? "");
  const categoryTranslations = Object.fromEntries(
    Object.entries(translations).filter(([, value]) => value.trim()),
  );
  const pristine =
    !!current &&
    name === current.name &&
    parentId === (current.parentId ?? "") &&
    JSON.stringify(categoryTranslations) === JSON.stringify(current.translations ?? {});
  const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
  const [primary, ...secondary] = locales;
  const primaryField = (
    <label className="grid min-w-0 gap-1 text-sm sm:col-span-2">
      {labels.name}
      <input
        aria-label={primary ? `${labels.name} (${primary.name})` : undefined}
        className={categoryInputClass}
        required
        maxLength={150}
        lang={primary?.code}
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
    </label>
  );
  return (
    <CategoryEditorForm
      title={current ? labels.editCategory : labels.newCategory}
      headingRef={headingRef}
      disabled={!onSave || pending}
      actions={actions}
      onSubmit={(event) => {
        event.preventDefault();
        if (pending || pristine) return;
        onSave?.({
          name,
          parentId: parentId || null,
          translations: categoryTranslations,
        });
      }}
      feedback={
        Boolean(error) && (
          <ErrorBadge>
            {code === "CATEGORY_IN_USE"
              ? labels.categoryInUse
              : code === "CATEGORY_NAME_TAKEN"
                ? labels.categoryNameTaken
                : code === "CONFLICT"
                  ? labels.categoryConflict
                  : labels.saveError}
          </ErrorBadge>
        )
      }
    >
      <label className="grid gap-1 text-sm">
        {labels.parentCategory}
        <NativeSelect
          className={categoryInputClass}
          value={parentId}
          disabled={!!current && categories.some((category) => category.parentId === current.id)}
          onChange={(event) => setParentId(event.target.value)}
        >
          <option value="">{labels.mainCategory}</option>
          {categories
            .filter((category) => !category.parentId && category.id !== current?.id)
            .map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
        </NativeSelect>
      </label>
      {primary ? (
        <CategoryLanguageFields name={primary.name}>{primaryField}</CategoryLanguageFields>
      ) : (
        primaryField
      )}
      {secondary.map(({ code, name }) => (
        <CategoryLanguageFields key={code} name={name}>
          <label className="grid min-w-0 gap-1 text-sm sm:col-span-2">
            {labels.name}
            <input
              aria-label={`${labels.name} (${name})`}
              className={categoryInputClass}
              maxLength={150}
              lang={code}
              value={translations[code] ?? ""}
              onChange={(event) => setTranslations({ ...translations, [code]: event.target.value })}
            />
          </label>
        </CategoryLanguageFields>
      ))}
      {onSave && (
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" type="submit" disabled={pristine}>
            {labels.save}
          </Button>
          {(current || name || parentId || Object.values(translations).some(Boolean)) && (
            <Button onClick={onCancel}>{labels.cancel}</Button>
          )}
        </div>
      )}
    </CategoryEditorForm>
  );
}
