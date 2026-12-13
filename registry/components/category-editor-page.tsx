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
import { ErrorBadge, LoadingBadge } from "@/components/status";
import { cn } from "@/components/utils/cn";
import { editorActionsClass, SlugInput, type SlugLinkLabels } from "@/components/utils/editor-form";
import {
  EditorLeaveDialog,
  useEditorNavigation,
  type EditorNavigationProps,
} from "@/components/utils/editor-navigation";
import {
  CategoryError,
  categoryName,
  planCategoryMove,
  type CategoriesClient,
  type CategoryMove,
  type NamedCategory,
  type NamedCategoryInput,
} from "@/components/utils/named-category";
import type { PublicRecordPath } from "@/components/utils/public-identifier";
import { useMutationAction, useOptimisticAction } from "@/components/utils/use-optimistic-action";

export const categoryEditorLabels = {
  back: "Back",
  cancel: "Cancel",
  categories: "Categories",
  categoryConflict: "This category has changed. Reopen it to review the latest version.",
  categoryDeleteError:
    "Could not delete. Check that the category is empty and unused, then try again.",
  categoryDeleted: "Category deleted.",
  categoryInUse: "Could not update all references to this category.",
  categoryParentTranslationRequired:
    "Translate the new parent into each language where this category is published.",
  categoryNameTaken: "This name is already used under the same parent.",
  categorySaved: "Category saved.",
  close: "Close",
  confirmDelete: "Delete",
  createAction: "Category",
  addChild: (name: string) => `Add subcategory to ${name}`,
  moveCategory: (name: string) => `Move ${name}`,
  moveHelp:
    "Drag to reorder or move a subcategory. On the keyboard, use Up and Down to reorder, or change the parent in the editor.",
  categoryMoved: "Category order saved.",
  moveError: "Could not move the category. Try again.",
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
  /** Host-owned selection. Use "new" for creation and undefined for the category list. */
  selection?: {
    id: string | undefined;
    /** Parent of the draft when the selection is "new". */
    parentId?: string;
    /** A completed mutation can update the URL without prompting to save its draft again. */
    onChange: (
      id: string | undefined,
      options?: { afterMutation?: true; parentId?: string },
    ) => void;
  };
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
  /** Persist a relative move and refresh the supplied categories. */
  onMove?: CategoriesClient["moveCategory"];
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
  selection,
  locale = "en",
  locales,
  backHref,
  linkComponent,
  className,
  labels: overrides,
  onSave,
  onDelete,
  onReplace,
  onMove,
  getPublicPath,
  slugLinkLabels,
  onNavigationStateChange,
  blockedNavigation,
}: CategoryEditorPageProps) {
  const labels = { ...categoryEditorLabels, ...overrides };
  const selectedId = selection?.id;
  const selectedParentId = selectedId === "new" ? selection?.parentId : undefined;
  const selectedCategory = categories.find((category) => category.id === selectedId);
  const [editor, setEditor] = useState<{
    key: number;
    draftName?: string;
    selectedId?: string;
    category?: NamedCategory;
    parentId?: string;
  }>(() => ({ key: 0, selectedId, category: selectedCategory, parentId: selectedParentId }));
  // Snapshot the opened revision so a refresh preserves the draft and its conflict check.
  if (
    editor.selectedId !== selectedId ||
    (selection && editor.parentId !== selectedParentId) ||
    (!editor.category && selectedCategory)
  ) {
    setEditor({
      key: editor.key + 1,
      selectedId,
      parentId: selectedParentId,
      category: editor.category?.id === selectedId ? editor.category : selectedCategory,
    });
  }
  const current = !selection || editor.category?.id === selectedId ? editor.category : undefined;
  const creating = selection ? selectedId === "new" : !current;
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
        if (proceed) {
          proceed();
          return;
        }
        if (selection && result.id !== selectedId) {
          setEditor((previous) => ({ ...previous, category: result }));
          selection.onChange(result.id, { afterMutation: true });
        } else {
          setEditor(({ key }) => ({ key: key + 1, selectedId, category: result }));
        }
      },
    );
    if (!accepted && save.isCurrent()) onNavigationStateChange?.({ dirty: true, pending: false });
    setSubmitting((owner) => (owner === saveOwner ? undefined : owner));
  }
  function select(id: string | undefined, category?: NamedCategory, parentId?: string) {
    if (selection) selection.onChange(id, parentId ? { parentId } : undefined);
    else setEditor(({ key }) => ({ key: key + 1, category, parentId }));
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
        onNavigationStateChange?.({ dirty: false, pending: false });
        if (selection) selection.onChange(undefined, { afterMutation: true });
        else select(undefined);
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
  const move = useOptimisticAction(deletion.items, onMove);
  const pending = saving || deletion.pending || move.pending;
  const selectCurrent = (id: string) => {
    if (current?.id !== id)
      select(
        id,
        deletion.items.find((category) => category.id === id),
      );
  };
  return (
    <CategoryManager
      rootRef={root}
      className={className}
      categories={move.value.map((category) => ({
        id: category.id,
        parentId: category.parentId,
        name: categoryName(category, locale),
      }))}
      selectedId={current?.id}
      draft={
        creating && onSave
          ? { parentId: editor.parentId, name: editor.draftName?.trim() || labels.newCategory }
          : undefined
      }
      onSelect={selectCurrent}
      title={labels.categories}
      backLabel={labels.back}
      backHref={backHref}
      linkComponent={linkComponent}
      onCreate={onSave ? () => select("new") : undefined}
      createDisabled={creating && !editor.parentId && !!selection}
      createLabel={labels.createAction}
      onCreateChild={
        onSave
          ? (id) => {
              if (editor.parentId !== id) select("new", undefined, id);
            }
          : undefined
      }
      addChildLabel={labels.addChild}
      onMove={
        onMove &&
        ((sourceId, { targetId, placement }) => {
          const source = categories.find((category) => category.id === sourceId);
          const target = categories.find((category) => category.id === targetId);
          if (!source || !target || pending) return;
          const input = {
            source: { id: source.id, version: source.version },
            target: { id: target.id, version: target.version },
            placement,
          };
          let started = false;
          void move
            .run(
              (latest) => previewCategoryMove(latest, input),
              () => {
                started = true;
                return onMove(input);
              },
              (result) => {
                notify(labels.categoryMoved);
                setEditor((selection) =>
                  selection.category?.id === source.id &&
                  selection.category.version === source.version
                    ? { ...selection, category: result }
                    : selection,
                );
              },
            )
            .catch((error: unknown) => {
              if (started && move.isCurrent())
                notify(categoryErrorLabel(error, labels) ?? labels.moveError, "error");
            });
        })
      }
      moveLabel={labels.moveCategory}
      moveHelp={labels.moveHelp}
      actionStatus={
        onMove && (
          <LoadingBadge label={labels.pending} className={move.pending ? undefined : "invisible"} />
        )
      }
      emptyLabel={labels.noCategories}
      disabled={pending}
    >
      {(current || (creating && onSave)) && (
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
          onDraftNameChange={
            current
              ? undefined
              : (draftName) => setEditor((previous) => ({ ...previous, draftName }))
          }
          createParentId={editor.parentId ?? ""}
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

function previewCategoryMove(categories: readonly NamedCategory[], input: CategoryMove) {
  try {
    const { moved, ordered, updates } = planCategoryMove(categories, input);
    if (!updates.length) return categories;
    const siblings = ordered.values();
    return categories.map((category) =>
      category.id === moved.id || category.parentId === moved.parentId
        ? (siblings.next().value ?? category)
        : category,
    );
  } catch (error) {
    // A refresh can invalidate the preview while the host is still resolving the write.
    if (error instanceof CategoryError) return categories;
    throw error;
  }
}

function categoryErrorLabel(error: unknown, labels: typeof categoryEditorLabels) {
  const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
  switch (code) {
    case "CATEGORY_IN_USE":
      return labels.categoryInUse;
    case "CATEGORY_NAME_TAKEN":
      return labels.categoryNameTaken;
    case "CATEGORY_PARENT_TRANSLATION_REQUIRED":
      return labels.categoryParentTranslationRequired;
    case "CONFLICT":
      return labels.categoryConflict;
  }
}

function NamedCategoryEditor({
  current,
  onDraftNameChange,
  createParentId,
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
  onDraftNameChange?: (name: string) => void;
  createParentId: string;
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
  const originalParentId = current?.parentId ?? createParentId;
  const [parentOverride, setParentOverride] = useState<string>();
  const parentId = parentOverride ?? originalParentId;
  const categoryTranslations = Object.fromEntries(
    Object.entries(translations).filter(([, value]) => value.trim()),
  );
  const filledSlugs = Object.fromEntries(Object.entries(slugs).filter(([, value]) => value.trim()));
  const dirty =
    name !== (current?.name ?? "") ||
    parentId !== originalParentId ||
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
                <ErrorBadge>{categoryErrorLabel(error, labels) ?? labels.saveError}</ErrorBadge>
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
        {current && (
          <label className="grid gap-1 text-sm">
            {labels.parentCategory}
            <NativeSelect
              className={categoryInputClass}
              value={parentId}
              disabled={categories.some((category) => category.parentId === current.id)}
              onChange={(event) => setParentOverride(event.target.value)}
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
        )}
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
                    onDraftNameChange?.(event.target.value);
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
