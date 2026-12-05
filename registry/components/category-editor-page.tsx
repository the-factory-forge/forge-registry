"use client";
import {
  useId,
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
  CategoryManager,
  categoryInputClass,
} from "@/components/category-manager";
import type { LinkProps } from "@/components/link";
import { NativeSelect } from "@/components/native-select";
import { RecordDeleteButton, useRecordDeletion } from "@/components/record-deletion";
import { ErrorBadge } from "@/components/status";
import { cn } from "@/components/utils/cn";
import { editorActionsClass, SlugInput, type SlugLinkLabels } from "@/components/utils/editor-form";
import {
  EditorLeaveDialog,
  useEditorNavigation,
  type EditorNavigationProps,
} from "@/components/utils/editor-navigation";
import {
  categoryName,
  type CategoriesClient,
  type NamedCategory,
  type NamedCategoryInput,
} from "@/components/utils/named-category";
import type { PublicRecordPath } from "@/components/utils/public-identifier";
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
  replacement: "Replacement category",
  noReplacement: "None (unused category)",
  chooseReplacement: "Choose a category",
  replaceDescription: "Assignments and subcategories will move to the replacement.",
  replacementError:
    "Could not delete. Choose a valid replacement for an in-use category, or refresh to check for changes.",
  slug: "Slug",
  unsavedTitle: "Keep your changes?",
  unsavedDescription: "Save or discard your category changes before continuing.",
  discardChanges: "Discard changes",
  pending: "Saving…",
  editCategory: "Edit category",
  mainCategory: "Main category",
  name: "Name",
  newCategory: "New category",
  noCategories: "No categories yet.",
  parentCategory: "Parent category",
  save: "Save",
  saveError: "Could not save. Your changes are still here. Try again.",
};
export interface CategoryEditorPageProps extends EditorNavigationProps {
  categories: readonly NamedCategory[];
  locale?: string;
  /** The first language is the primary name and fallback. */
  locales: readonly { code: string; name: string }[];
  labels?: Partial<typeof categoryEditorLabels>;
  backHref?: string;
  linkComponent?: ComponentType<LinkProps>;
  className?: string;
  /** Supply callbacks that update host data only to authorized category managers. */
  onSave?: (
    input: NamedCategoryInput,
    current?: Pick<NamedCategory, "id" | "version">,
    createId?: string,
  ) => Promise<NamedCategory>;
  getPublicPath?: PublicRecordPath;
  slugLinkLabels?: SlugLinkLabels;
  /** Supply when the host can replace references across every installed plugin. */
  onReplace?: (id: string, version: number, replacementId: string) => Promise<void>;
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
  onReplace,
  getPublicPath,
  slugLinkLabels,
  onNavigationStateChange,
  blockedNavigation,
}: CategoryEditorPageProps) {
  const labels = { ...categoryEditorLabels, ...overrides };
  const [editor, setEditor] = useState<{ key: number; category?: NamedCategory }>({ key: 0 });
  const current = editor.category;
  const [replacementId, setReplacementId] = useState("");
  const hasChildren = !!current && categories.some((category) => category.parentId === current.id);
  const replacementOptions =
    current && onReplace
      ? categories.filter(
          (category) => category.id !== current.id && (!hasChildren || !category.parentId),
        )
      : [];
  const notify = useActionToast();
  const saveOwner = useMemo(() => ({ onSave, editor }), [onSave, editor]);
  const save = useMutationAction(saveOwner);
  const [submitting, setSubmitting] = useState<typeof saveOwner>();
  const saving = submitting === saveOwner || save.pending;
  async function saveCategory(input: NamedCategoryInput, createId?: string, proceed?: () => void) {
    if (!onSave || saving) return;
    // Back can run in the same event turn, before the mutation observer publishes pending.
    setSubmitting(saveOwner);
    onNavigationStateChange?.({ dirty: true, pending: true });
    const accepted = await save.run(
      () => onSave(input, current && { id: current.id, version: current.version }, createId),
      (result) => {
        onNavigationStateChange?.({ dirty: false, pending: false });
        notify(labels.categorySaved);
        proceed?.();
        select(result);
      },
    );
    if (!accepted && save.isCurrent()) onNavigationStateChange?.({ dirty: true, pending: false });
    setSubmitting((owner) => (owner === saveOwner ? undefined : owner));
  }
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
        if (!current || current.id !== id) throw new Error("CONFLICT");
        if (onReplace && replacementId) await onReplace(id, current.version, replacementId);
        else await onDelete(id, current.version);
        select();
      }),
    confirmationContent: (deleting) =>
      onReplace &&
      current && (
        <label className="grid gap-1 text-sm">
          {labels.replacement}
          <NativeSelect
            className={categoryInputClass}
            value={replacementId}
            onChange={(event) => setReplacementId(event.target.value)}
            disabled={deleting}
          >
            <option value="" disabled={hasChildren}>
              {hasChildren ? labels.chooseReplacement : labels.noReplacement}
            </option>
            {replacementOptions.map((category) => {
              const parent = categories.find((item) => item.id === category.parentId);
              return (
                <option key={category.id} value={category.id}>
                  {parent && categoryName(parent, locale) + " / "}
                  {categoryName(category, locale)}
                </option>
              );
            })}
          </NativeSelect>
          {replacementId && (
            <span className="text-muted-foreground">{labels.replaceDescription}</span>
          )}
        </label>
      ),
    confirmDisabled:
      !!onReplace &&
      ((hasChildren && !replacementId) ||
        (!!replacementId && !replacementOptions.some((c) => c.id === replacementId))),
    label: labels.deleteCategory,
    returnFocus: root,
    disabled: saving,
    labels: {
      deleteDescription: labels.deleteDescription,
      cancel: labels.cancel,
      close: labels.close,
      confirmDelete: labels.confirmDelete,
      pending: labels.deleting,
      deleted: labels.categoryDeleted,
      actionError: onReplace ? labels.replacementError : labels.categoryDeleteError,
    },
  });
  const pending = saving || deletion.pending;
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
          {...{
            current,
            categories,
            locales,
            labels,
            pending,
            getPublicPath,
            slugLinkLabels,
            onNavigationStateChange,
            blockedNavigation,
          }}
          headingRef={heading}
          error={save.error}
          onSave={onSave && saveCategory}
          deleteAction={
            current &&
            onDelete && (
              <RecordDeleteButton
                disabled={pending || (hasChildren && (!onReplace || !replacementOptions.length))}
                label={labels.deleteCategory}
                onClick={(event) => {
                  setReplacementId("");
                  deletion.open(current.id, event.currentTarget);
                }}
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
  deleteAction,
  headingRef,
  getPublicPath,
  slugLinkLabels,
  blockedNavigation,
  onNavigationStateChange,
}: EditorNavigationProps & {
  current?: NamedCategory;
  categories: readonly NamedCategory[];
  locales: CategoryEditorPageProps["locales"];
  labels: typeof categoryEditorLabels;
  pending: boolean;
  error: unknown;
  onSave?: (input: NamedCategoryInput, createId?: string, proceed?: () => void) => void;
  getPublicPath?: PublicRecordPath;
  slugLinkLabels?: SlugLinkLabels;
  deleteAction?: ReactNode;
  headingRef: Ref<HTMLHeadingElement>;
}) {
  const fieldsId = `factory-category-${useId()}`;
  const form = useRef<HTMLFormElement>(null);
  const [createId] = useState(() => (!current && getPublicPath ? crypto.randomUUID() : undefined));
  const [slugs, setSlugs] = useState(current?.slugs ?? {});
  const [name, setName] = useState(current?.name ?? "");
  const [translations, setTranslations] = useState(current?.translations ?? {});
  const [parentId, setParentId] = useState(current?.parentId ?? "");
  const categoryTranslations = Object.fromEntries(
    Object.entries(translations).filter(([, value]) => value.trim()),
  );
  const filledSlugs = Object.fromEntries(Object.entries(slugs).filter(([, value]) => value.trim()));
  const dirty =
    name !== (current?.name ?? "") ||
    parentId !== (current?.parentId ?? "") ||
    JSON.stringify(categoryTranslations) !== JSON.stringify(current?.translations ?? {}) ||
    JSON.stringify(filledSlugs) !== JSON.stringify(current?.slugs ?? {});
  const pristine = !!current && !dirty;
  const navigation = useEditorNavigation(!!onSave && dirty, pending, onNavigationStateChange);
  const submit = (leaving = false) => {
    if (pending || pristine || !onSave) return;
    if (!form.current?.reportValidity()) {
      if (leaving) blockedNavigation?.reset();
      return;
    }
    onSave(
      {
        name,
        nameLocale: current?.nameLocale ?? locales[0]?.code,
        parentId: parentId || null,
        translations: categoryTranslations,
        ...(getPublicPath && { slugs: filledSlugs }),
      },
      createId,
      leaving && blockedNavigation ? () => navigation.resume(blockedNavigation.proceed) : undefined,
    );
  };
  function slugField(code: string) {
    if (!getPublicPath) return null;
    const id = current?.id ?? createId;
    return (
      <div className="grid min-w-0 gap-1 text-sm">
        <label htmlFor={fieldsId + code}>{labels.slug}</label>
        <SlugInput
          id={fieldsId + code}
          value={slugs[code] ?? ""}
          maxLength={120}
          className={categoryInputClass}
          linkLabels={slugLinkLabels}
          publicPath={id ? getPublicPath(code, { id, slug: slugs[code] }) : undefined}
          onChange={(event) => setSlugs({ ...slugs, [code]: event.target.value })}
        />
      </div>
    );
  }
  const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
  const primary =
    locales.find(({ code }) => code === current?.nameLocale) ??
    (current?.nameLocale ? { code: current.nameLocale, name: current.nameLocale } : locales[0]);
  const languages = [primary, ...locales.filter(({ code }) => code !== primary?.code)];
  return (
    <>
      <EditorLeaveDialog
        open={!!blockedNavigation}
        pending={pending}
        labels={labels}
        saveLabel={labels.save}
        feedback={error ? { error: true, message: labels.saveError } : undefined}
        onCancel={() => {
          if (!pending) blockedNavigation?.reset();
        }}
        onDiscard={() => {
          if (!pending && blockedNavigation) navigation.resume(blockedNavigation.proceed);
        }}
        onSave={() => submit(true)}
      />
      <CategoryEditorForm
        formRef={form}
        title={current ? labels.editCategory : labels.newCategory}
        headingRef={headingRef}
        disabled={!onSave || pending}
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
        footer={
          (deleteAction || onSave) && (
            <div
              className={cn(editorActionsClass, "bg-card supports-[backdrop-filter]:bg-card/80")}
            >
              {deleteAction}
              {Boolean(error) && (
                <ErrorBadge>
                  {code === "CATEGORY_IN_USE"
                    ? labels.categoryInUse
                    : code === "CATEGORY_NAME_TAKEN"
                      ? labels.categoryNameTaken
                      : code === "CONFLICT"
                        ? labels.categoryConflict
                        : labels.saveError}
                </ErrorBadge>
              )}
              {onSave && (
                <Button
                  className="ms-auto"
                  variant="primary"
                  type="submit"
                  disabled={pending || pristine}
                >
                  {labels.save}
                </Button>
              )}
            </div>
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
        {languages.map((language) => {
          const isPrimary = language === primary;
          const nameField = (
            <label
              key={language?.code ?? "primary"}
              className={cn(
                "grid min-w-0 items-center gap-y-1 self-start text-sm",
                language && "grid-cols-[auto_minmax(0,1fr)] gap-x-2",
              )}
            >
              <span className={language ? "col-start-2" : undefined}>{labels.name}</span>
              {language && (
                <span aria-hidden="true" className="font-medium text-muted-foreground">
                  {language.code.toUpperCase()}:
                </span>
              )}
              <input
                aria-label={language ? `${labels.name} (${language.name})` : undefined}
                className={categoryInputClass}
                required={isPrimary}
                maxLength={150}
                lang={language?.code}
                value={language && !isPrimary ? (translations[language.code] ?? "") : name}
                onChange={(event) => {
                  if (language && !isPrimary) {
                    setTranslations({ ...translations, [language.code]: event.target.value });
                  } else {
                    setName(event.target.value);
                  }
                }}
              />
            </label>
          );
          return language ? (
            <fieldset
              key={language.code}
              className={cn("grid min-w-0 gap-4", getPublicPath && "sm:grid-cols-2")}
            >
              <legend className="sr-only">{language.name}</legend>
              {nameField}
              {slugField(language.code)}
            </fieldset>
          ) : (
            nameField
          );
        })}
      </CategoryEditorForm>
    </>
  );
}
