"use client";
import { useId, useRef, useState, type SubmitEvent } from "react";

import { Button } from "@/components/buttons";
import {
  CategoryEditorForm,
  CategoryLanguageFields,
  categoryInputClass,
} from "@/components/category-manager";
import { NativeSelect } from "@/components/native-select";
import {
  BlogLeaveDialog,
  useBlogEditorState,
  type BlogEditorNavigationProps,
} from "@/components/plugins/blogs/editor-navigation";
import type { blogsLabels, BlogsLabels } from "@/components/plugins/blogs/labels";
import type { BlogCategory, BlogLocale, BlogsClient } from "@/components/plugins/blogs/types";
import {
  BlogEditorClient,
  ConfirmDelete,
  Feedback,
  useBlogAction,
} from "@/components/plugins/blogs/ui";
import { SlugInput } from "@/components/utils/editor-form";
import type { PublicRecordPath } from "@/components/utils/public-identifier";

export interface BlogCategoryEditorProps extends BlogEditorNavigationProps {
  getPublicPath?: PublicRecordPath;
  category?: BlogCategory;
  categories: BlogCategory[];
  locales: BlogLocale[];
  client: BlogsClient;
  disabled: boolean;
  labels: typeof blogsLabels & Pick<BlogsLabels, "slugLink">;
  onSaved: (category: BlogCategory, leaving: boolean) => void;
  onDeleted: () => void;
}

export function BlogCategoryEditor(props: BlogCategoryEditorProps) {
  return (
    <BlogEditorClient value={props.client}>
      <BlogCategoryEditorContent key={props.category?.id ?? "new"} {...props} />
    </BlogEditorClient>
  );
}

function BlogCategoryEditorContent({
  getPublicPath,
  category,
  categories,
  locales,
  client,
  disabled,
  labels,
  onSaved,
  onDeleted,
  blockedNavigation,
  onNavigationStateChange,
}: BlogCategoryEditorProps) {
  const prefix = `factory-blog-category-${useId()}`;
  const [createId] = useState(() => (!category && getPublicPath ? crypto.randomUUID() : undefined));
  const [base, setBase] = useState(category),
    [translations, setTranslations] = useState(category?.translations ?? {}),
    [parentId, setParent] = useState(category?.parentId ?? "");
  const categoryId = base?.id ?? createId;
  const action = useBlogAction(labels);
  const snapshot = JSON.stringify([translations, parentId]);
  const [savedSnapshot, setSavedSnapshot] = useState(snapshot);
  const pristine = !!base && snapshot === savedSnapshot;
  const form = useRef<HTMLFormElement>(null);
  const editor = useBlogEditorState(
    !disabled && snapshot !== savedSnapshot,
    action.pending,
    onNavigationStateChange,
  );
  async function submit(event?: SubmitEvent<HTMLFormElement>, leaving = false) {
    event?.preventDefault();
    if (action.pending || disabled || pristine) return;
    if (!form.current?.checkValidity()) {
      blockedNavigation?.reset();
      requestAnimationFrame(() => form.current?.reportValidity());
      return;
    }
    const input = {
      id: base?.id,
      ...(!base && createId && { createId }),
      version: base?.version,
      parentId: parentId || null,
      translations: Object.fromEntries(
        Object.entries(translations).filter(([, value]) => value.name.trim()),
      ),
    };
    await action.run(
      JSON.stringify(input),
      (requestId) => client.saveCategory({ ...input, requestId }),
      labels.categorySaved,
      (result) => {
        const proceed = leaving ? blockedNavigation?.proceed : undefined;
        setSavedSnapshot(JSON.stringify([result.translations, result.parentId ?? ""]));
        setParent(result.parentId ?? "");
        setBase(result);
        setTranslations(result.translations);
        onSaved(result, !!proceed);
        if (proceed) editor.resume(proceed);
      },
    );
  }
  return (
    <>
      <BlogLeaveDialog
        open={!!blockedNavigation}
        pending={action.pending}
        labels={labels}
        feedback={action.feedback}
        saveLabel={labels.saveCategory}
        onCancel={() => {
          if (!action.pending) blockedNavigation?.reset();
        }}
        onDiscard={() => {
          if (!action.pending && blockedNavigation) editor.resume(blockedNavigation.proceed);
        }}
        onSave={() => void submit(undefined, true)}
      />
      <CategoryEditorForm
        formRef={form}
        onSubmit={(event) => void submit(event)}
        title={base ? labels.edit : labels.newCategory}
        disabled={action.pending}
        actions={
          base &&
          !disabled && (
            <ConfirmDelete
              labels={labels}
              title={labels.deleteCategoryTitle}
              label={labels.deleteCategory}
              description={labels.deleteCategoryDescription}
              disabled={action.pending}
              onDelete={(requestId) =>
                client.deleteCategory({ id: base.id, version: base.version, requestId })
              }
              onDeleted={onDeleted}
            />
          )
        }
        feedback={<Feedback {...action.feedback} />}
      >
        <label className="block space-y-2 text-sm">
          <span>{labels.parent}</span>
          <NativeSelect
            className={categoryInputClass}
            disabled={disabled}
            value={parentId}
            onChange={(e) => setParent(e.target.value)}
          >
            <option value="">{labels.noParent}</option>
            {categories
              .filter((c) => !c.parentId && c.id !== base?.id)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {Object.values(c.translations)[0]?.name}
                </option>
              ))}
          </NativeSelect>
        </label>
        {locales.map((locale) => (
          <CategoryLanguageFields key={locale.code} name={locale.name}>
            <label className="space-y-2 text-sm">
              <span>{labels.categoryName}</span>
              <input
                className={categoryInputClass}
                disabled={disabled}
                maxLength={150}
                value={translations[locale.code]?.name ?? ""}
                onChange={(e) =>
                  setTranslations((t) => ({
                    ...t,
                    [locale.code]: {
                      name: e.target.value,
                      slug: t[locale.code]?.slug ?? "",
                    },
                  }))
                }
              />
            </label>
            <div className="min-w-0 space-y-2 text-sm">
              <label htmlFor={`${prefix}-${locale.code}-slug`}>{labels.slug}</label>
              <SlugInput
                id={`${prefix}-${locale.code}-slug`}
                linkLabels={labels.slugLink}
                disabled={disabled}
                publicPath={
                  categoryId
                    ? getPublicPath?.(locale.code, {
                        id: categoryId,
                        slug: translations[locale.code]?.slug,
                      })
                    : undefined
                }
                className={categoryInputClass}
                maxLength={120}
                value={translations[locale.code]?.slug ?? ""}
                onChange={(e) =>
                  setTranslations((t) => ({
                    ...t,
                    [locale.code]: { name: t[locale.code]?.name ?? "", slug: e.target.value },
                  }))
                }
              />
            </div>
          </CategoryLanguageFields>
        ))}
        <Button variant="primary" type="submit" disabled={disabled || pristine}>
          {action.pending ? labels.pending : labels.saveCategory}
        </Button>
      </CategoryEditorForm>
    </>
  );
}
