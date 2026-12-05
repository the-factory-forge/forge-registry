"use client";
import { PlusIcon, RefreshCwIcon, SettingsIcon, PencilIcon } from "lucide-react";
import {
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type SubmitEvent,
} from "react";

import { ActionToastProvider } from "@/components/action-toast";
import { BreadcrumbLink, PageBreadcrumb } from "@/components/back-link";
import { Button } from "@/components/buttons";
import { CategoryManager } from "@/components/category-manager";
import { DataTable, tableColumn } from "@/components/data-table";
import { IconTooltip } from "@/components/icon-tooltip";
import { Link } from "@/components/link";
import { useLoadingActivity, LoadingBadge, LoadingTableRows } from "@/components/loading-indicator";
import {
  type BlogCategoryEditorProps,
  BlogCategoryEditor,
} from "@/components/plugins/blogs/category-editor";
import type { BlogEditorNavigationProps } from "@/components/plugins/blogs/editor-navigation";
import { useHistoryPublication } from "@/components/plugins/blogs/history";
import { blogsLabels } from "@/components/plugins/blogs/labels";
import {
  BLOG_SORT_FIELDS,
  blogStatuses,
  type BlogStatus,
  blogDefaultSort,
  type BlogSortField,
} from "@/components/plugins/blogs/types";
import type {
  BlogArticle,
  BlogCapabilities,
  BlogCategory,
  BlogListItem,
  BlogLocale,
  BlogPage,
  BlogsAppearanceProps,
  BlogsClient,
} from "@/components/plugins/blogs/types";
import {
  BlogEditorClient,
  cardClass,
  ConfirmDelete,
  errorMessage,
  Feedback,
  iconButtonClass,
  inputClass,
  outlineButtonClass,
  pageClass,
  Pagination,
  primaryClass,
  useBlogAction,
} from "@/components/plugins/blogs/ui";
import { blogStatusClass } from "@/components/plugins/blogs/ui";
import { sortBlogItems } from "@/components/plugins/blogs/utils";
import { hasUnpublishedChanges } from "@/components/plugins/blogs/utils";
import { StatusToggle, statusBadgeClass } from "@/components/status-toggle";
import { TableSearch } from "@/components/table-search";
import {
  TableBulkDelete,
  TableSelectionCheckbox,
  useTableSelection,
} from "@/components/table-selection";
import { TableSortHeader, useTableSort, type TableSortProps } from "@/components/table-sort";
import {
  TableStatusFilter,
  useTableStatusFilter,
  type TableStatusFilterProps,
} from "@/components/table-status-filter";
import { Tabs } from "@/components/tabs";
import { cn } from "@/components/utils/cn";
import { submitFormOnShortcut } from "@/components/utils/dialog-submit";
import {
  tableActionCellClass,
  tableActionHeaderClass,
  tableActionsClass,
  tableCellClass,
  tableClass,
  tablePanelClass,
  tableRowClass,
} from "@/components/utils/table-styles";
import { retainRemovedItems, useOptimisticAction } from "@/components/utils/use-optimistic-action";
export {
  BlogEditPage,
  type BlogEditPageProps,
  type BlogEditPageLoadingProps,
} from "@/components/plugins/blogs/editor";

export interface BlogsPageProps
  extends BlogsAppearanceProps, TableSortProps<BlogSortField>, TableStatusFilterProps<BlogStatus> {
  data: BlogPage<BlogListItem>;
  search: string;
  onSearchChange: (value: string) => void;
  onPageChange: (page: number) => void;
  editHref: (id: string) => string;
  newHref: string;
  categoriesHref: string;
  capabilities: BlogCapabilities;
  capabilitiesForArticle?: (article: BlogListItem) => BlogCapabilities;
  onDelete?: (id: string, requestId: string) => Promise<void>;
  client?: BlogsClient;
  onSetPublished?: (
    id: string,
    locale: string,
    published: boolean,
    requestId: string,
  ) => Promise<void>;
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
}
function BlogsPageContent({
  data: suppliedData,
  search,
  onSearchChange,
  onPageChange,
  editHref,
  newHref,
  categoriesHref,
  capabilities,
  capabilitiesForArticle,
  onDelete,
  onSetPublished,
  client,
  loading,
  error: loadError,
  onRetry,
  labels: overrides,
  linkComponent: BlogLink = Link,
  formatDate = (iso) => new Date(iso).toISOString().slice(0, 10),
  className,
  statusFilter: controlledStatus,
  onStatusFilterChange,
  ...sortProps
}: BlogsPageProps) {
  const statusFilter = useTableStatusFilter({
    statusFilter: controlledStatus,
    onStatusFilterChange,
  });
  const { status } = statusFilter;
  useLoadingActivity(!!loading);
  const labels = { ...blogsLabels, ...overrides };
  const optimistic = useOptimisticAction(suppliedData, useContext(BlogEditorClient));
  const complete = suppliedData.total <= suppliedData.items.length;
  const order = useTableSort<BlogSortField>(
    sortProps,
    blogDefaultSort,
    undefined,
    complete || sortProps.onSortChange
      ? { owner: "blogs", key: "posts", legacyKey: "blog", fields: BLOG_SORT_FIELDS }
      : undefined,
  );
  const toggleAction = useBlogAction(labels);
  const historyPublication = useHistoryPublication(client, labels, (result) => {
    void optimistic.run(
      (page) => ({
        ...page,
        items: page.items.map((post) =>
          post.id === result.id
            ? {
                ...post,
                translations: post.translations.map((translation) => ({
                  ...translation,
                  status: !result.translations[translation.locale]?.published
                    ? "draft"
                    : hasUnpublishedChanges(result, translation.locale)
                      ? "changed"
                      : "published",
                })),
              }
            : post,
        ),
      }),
      async () => {},
    );
  });
  const publishing = historyPublication.publishing;
  const data = publishing
    ? {
        ...optimistic.value,
        items: optimistic.value.items.map((post) =>
          post.id === publishing.id
            ? {
                ...post,
                translations: post.translations.map((translation) =>
                  translation.locale === publishing.locale
                    ? { ...translation, status: "published" as const }
                    : translation,
                ),
              }
            : post,
        ),
      }
    : optimistic.value;
  const error =
    loadError || (optimistic.error ? errorMessage(optimistic.error, labels) : undefined);
  const articleCapabilities = (post: BlogListItem) =>
    capabilitiesForArticle?.(post) ?? capabilities;
  const showDelete = !!onDelete && (capabilities.delete || !!capabilitiesForArticle);
  const matchingItems = status
    ? data.items.filter((post) =>
        post.translations.some((translation) => translation.status === status),
      )
    : data.items;
  const orderedItems =
    complete && !sortProps.onSortChange ? sortBlogItems(matchingItems, order.value) : matchingItems;
  const selectable = showDelete
    ? matchingItems.filter((post) => articleCapabilities(post).delete)
    : [];
  const selection = useTableSelection(
    selectable,
    JSON.stringify([search, status, suppliedData.page, order.value]),
  );
  const selectionDisabled =
    loading ||
    !!loadError ||
    optimistic.pending ||
    selection.pending ||
    toggleAction.pending ||
    historyPublication.pending;
  function togglePublication(post: BlogListItem, locale: string, published: boolean) {
    if (!articleCapabilities(post).publish || !onSetPublished || selectionDisabled) return;
    if (published && client?.history) {
      void toggleAction.run(JSON.stringify(["history-target", post.id, locale]), async () => {
        const article = await client.get(post.id),
          versionId = article.translations[locale]?.history?.currentId;
        if (!toggleAction.isCurrent()) return;
        if (versionId)
          await historyPublication.prepare({
            id: post.id,
            version: article.version,
            locale,
            versionId,
          });
        else await onSetPublished(post.id, locale, published, crypto.randomUUID());
        return true;
      });
      return;
    }
    void toggleAction.run(
      JSON.stringify([post.id, locale, published]),
      (requestId) =>
        optimistic.run(
          (page) => ({
            ...page,
            items: page.items.map((row) =>
              row.id === post.id
                ? {
                    ...row,
                    translations: row.translations.map((translation) =>
                      translation.locale === locale
                        ? { ...translation, status: published ? "published" : "draft" }
                        : translation,
                    ),
                  }
                : row,
            ),
          }),
          () => onSetPublished(post.id, locale, published, requestId),
        ),
      published ? labels.publishedSuccess : labels.unpublishedSuccess,
    );
  }
  return (
    <section className={cn(pageClass, className)}>
      {historyPublication.dialog}
      <Feedback {...historyPublication.feedback} />
      <div className={cn(tablePanelClass, "space-y-5")}>
        <header className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="font-sans text-base font-semibold">{labels.blogs}</h1>
          <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-2">
            <TableSearch
              value={search}
              onValueChange={onSearchChange}
              label={labels.search}
              clearLabel={labels.clearSearch}
            />
            <TableStatusFilter
              {...statusFilter}
              label={labels.filterByStatus}
              allLabel={labels.allStatuses}
              options={blogStatuses.map((value) => ({
                value,
                label: labels[value],
                className: blogStatusClass[value],
              }))}
            />
            {capabilities.manageCategories && (
              <BlogLink href={categoriesHref} className={outlineButtonClass}>
                <SettingsIcon className="size-4 shrink-0" aria-hidden="true" />
                {labels.categories}
              </BlogLink>
            )}
            {capabilities.create && (
              <BlogLink href={newHref} className={primaryClass}>
                <PlusIcon className="size-4 shrink-0" aria-hidden="true" />
                {labels.createAction ?? labels.newPost}
              </BlogLink>
            )}
          </div>
        </header>
        {!capabilities.edit && <Feedback message={labels.readOnly} />}
        <div className="relative overflow-x-auto">
          <DataTable
            className={tableClass}
            aria-busy={loading}
            data={retainRemovedItems(orderedItems, suppliedData.items, optimistic.pending)}
            getRowId={(post) => post.id}
            columns={[
              tableColumn(
                "select",
                showDelete && (
                  <th scope="col" className="w-10 p-2">
                    <TableSelectionCheckbox
                      label={labels.selectAllRows}
                      checked={selection.all}
                      mixed={selection.mixed}
                      onChange={selection.toggleAll}
                      disabled={selectionDisabled || !selectable.length}
                    />
                  </th>
                ),
              ),
              ...BLOG_SORT_FIELDS.map((field) =>
                tableColumn(
                  field,
                  <TableSortHeader
                    {...order}
                    onValueChange={
                      complete || sortProps.onSortChange ? order.onValueChange : undefined
                    }
                    field={field}
                    label={field === "updatedAt" ? labels.modified : labels[field]}
                  />,
                ),
              ),
              tableColumn(
                "actions",
                <th scope="col" className={tableActionHeaderClass}>
                  <div className="flex items-center justify-end gap-2">
                    <span className="sr-only">{labels.actions}</span>
                    {showDelete && (
                      <TableBulkDelete
                        selection={selection}
                        getName={(post) => post.title}
                        onDelete={(post, requestId) => onDelete!(post.id, requestId)}
                        labels={labels}
                        disabled={selectionDisabled}
                      />
                    )}
                  </div>
                </th>,
              ),
            ]}
            caption={
              loading &&
              matchingItems.length > 0 && (
                <caption className="caption-bottom py-2 text-end">
                  <LoadingBadge label={labels.loading} />
                </caption>
              )
            }
            headerRowClassName={tableRowClass}
            bodyClassName="[&_tr:last-child]:border-0"
            beforeRows={
              loading && !matchingItems.length && !error ? (
                <LoadingTableRows columns={7 + (showDelete ? 1 : 0)} label={labels.loading} />
              ) : (
                ((error && !loading) || matchingItems.length === 0) && (
                  <tr>
                    <td colSpan={7 + (showDelete ? 1 : 0)} className={cn(tableCellClass, "py-8")}>
                      <div className="flex flex-wrap items-center gap-2">
                        {loading ? (
                          <LoadingBadge label={labels.loading} />
                        ) : (
                          <Feedback message={error || labels.empty} error={!!error} />
                        )}
                        {error && !loading && onRetry && (
                          <Button variant="secondary" onClick={onRetry}>
                            <RefreshCwIcon className="size-4 shrink-0" aria-hidden="true" />
                            {labels.retry}
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              )
            }
          >
            {(post) => {
              const canPublish = articleCapabilities(post).publish && !!onSetPublished;
              return (
                <tr
                  hidden={
                    selection.isDeleting(post.id) ||
                    !matchingItems.some((row) => row.id === post.id)
                  }
                  className={tableRowClass}
                >
                  {showDelete && (
                    <td className="w-10 p-2">
                      <TableSelectionCheckbox
                        label={`${labels.selectRow}: ${post.title}`}
                        checked={selection.isSelected(post.id)}
                        mixed={false}
                        onChange={(checked) => selection.toggle(post.id, checked)}
                        disabled={selectionDisabled || !articleCapabilities(post).delete}
                      />
                    </td>
                  )}
                  <td className={cn(tableCellClass, "min-w-48 font-medium")}>
                    <BlogLink
                      href={editHref(post.id)}
                      className="block max-w-48 truncate text-foreground hover:underline md:max-w-72"
                    >
                      {post.title}
                    </BlogLink>
                  </td>
                  <td className={tableCellClass}>
                    <p className="max-w-48 truncate" title={post.categoryNames?.join(", ")}>
                      {post.categoryNames?.join(", ") || "—"}
                    </p>
                  </td>
                  <td className={tableCellClass}>
                    <div className="flex w-max items-center gap-2">
                      {post.translations.map(({ locale, status }) =>
                        canPublish ? (
                          <StatusToggle
                            key={locale}
                            label={`${labels.publicationStatus}: ${locale.toUpperCase()}`}
                            description={labels[status]}
                            pressed={status !== "draft"}
                            disabled={
                              loading ||
                              optimistic.pending ||
                              selection.pending ||
                              toggleAction.pending ||
                              !!loadError
                            }
                            onPressedChange={(pressed) => togglePublication(post, locale, pressed)}
                            className={blogStatusClass[status]}
                          >
                            {locale.toUpperCase()}
                          </StatusToggle>
                        ) : (
                          <span
                            key={locale}
                            title={labels[status]}
                            className={cn(
                              statusBadgeClass,
                              "before:size-1.5 before:shrink-0 before:rounded-full before:bg-current",
                              blogStatusClass[status],
                            )}
                          >
                            {locale.toUpperCase()}
                            <span className="sr-only">{labels[status]}</span>
                          </span>
                        ),
                      )}
                    </div>
                  </td>
                  <td className={tableCellClass}>
                    <span
                      className="block max-w-32 truncate"
                      title={(post.author ?? post.editor).name}
                    >
                      {(post.author ?? post.editor).name}
                    </span>
                  </td>
                  <td className={tableCellClass}>
                    <span className="block max-w-32 truncate" title={post.editor.name}>
                      {post.editor.name}
                    </span>
                  </td>
                  <td className={cn(tableCellClass, "whitespace-nowrap")}>
                    <time dateTime={post.updatedAt}>{formatDate(post.updatedAt, "")}</time>
                  </td>
                  <td className={tableActionCellClass}>
                    <div className={tableActionsClass}>
                      <IconTooltip label={`${labels.edit}: ${post.title}`}>
                        <BlogLink
                          href={editHref(post.id)}
                          className={iconButtonClass}
                          aria-label={`${labels.edit}: ${post.title}`}
                        >
                          <PencilIcon className="size-4 shrink-0" aria-hidden="true" />
                        </BlogLink>
                      </IconTooltip>
                      {showDelete && articleCapabilities(post).delete && (
                        <ConfirmDelete
                          labels={labels}
                          disabled={selectionDisabled}
                          title={`${labels.deleteTitle}: ${post.title}`}
                          label={`${labels.delete}: ${post.title}`}
                          description={labels.deleteDescription}
                          onDelete={(requestId) =>
                            optimistic.run(
                              (page) => ({
                                ...page,
                                items: page.items.filter((row) => row.id !== post.id),
                                total: Math.max(0, suppliedData.total - 1),
                              }),
                              () => onDelete!(post.id, requestId),
                            )
                          }
                        />
                      )}
                    </div>
                  </td>
                </tr>
              );
            }}
          </DataTable>
        </div>
        <Pagination
          {...data}
          total={complete && status ? matchingItems.length : data.total}
          onPageChange={onPageChange}
          labels={labels}
          disabled={selectionDisabled}
        />
      </div>
    </section>
  );
}
export interface BlogNewPageProps extends BlogsAppearanceProps {
  client: BlogsClient;
  locales: BlogLocale[];
  defaultLocale: string;
  backHref: string;
  onCreated: (article: BlogArticle) => void;
  capabilities: BlogCapabilities;
}
function BlogNewPageContent({
  client,
  locales,
  defaultLocale,
  backHref,
  onCreated,
  capabilities,
  labels: overrides,
  linkComponent: BlogLink = Link,
  className,
}: BlogNewPageProps) {
  const labels = { ...blogsLabels, ...overrides },
    action = useBlogAction(labels),
    id = `factory-blog-form-${useId()}`;
  const [title, setTitle] = useState(""),
    [locale, setLocale] = useState(defaultLocale);
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = await action.run(JSON.stringify([title, locale]), (requestId) =>
      client.create({ title, locale, requestId }),
    );
    if (result) onCreated(result);
  }
  return (
    <section className={cn(pageClass, className)}>
      <PageBreadcrumb
        backLink={
          <BreadcrumbLink linkComponent={BlogLink} href={backHref}>
            {labels.back}
          </BreadcrumbLink>
        }
      >
        <h1 className="font-serif text-3xl font-semibold">{labels.newPost}</h1>
      </PageBreadcrumb>
      <form
        onKeyDownCapture={submitFormOnShortcut}
        onSubmit={(e) => void submit(e)}
        className={cn(cardClass, "max-w-2xl space-y-5")}
      >
        <fieldset disabled={action.pending || !capabilities.create} className="space-y-5">
          <Tabs.Root value={locale} onValueChange={(value) => setLocale(value as string)}>
            <Tabs.List aria-label={labels.language}>
              {locales.map((l) => (
                <Tabs.Tab
                  key={l.code}
                  type="button"
                  value={l.code}
                  disabled={action.pending || !capabilities.create}
                >
                  {l.name}
                </Tabs.Tab>
              ))}
            </Tabs.List>
            <Tabs.Panel key={locale} value={locale} className="space-y-2 pt-5">
              <label htmlFor={`${id}-title`}>{labels.title} *</label>
              <input
                id={`${id}-title`}
                required
                maxLength={250}
                className={inputClass}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </Tabs.Panel>
          </Tabs.Root>
          <Button variant="primary" type="submit" disabled={!title.trim()}>
            {action.pending ? labels.pending : labels.create}
          </Button>
        </fieldset>
        <Feedback {...action.feedback} />
      </form>
    </section>
  );
}
export interface BlogCategoriesPageProps extends BlogsAppearanceProps, BlogEditorNavigationProps {
  getPublicPath?: BlogCategoryEditorProps["getPublicPath"];
  client: BlogsClient;
  categories: BlogCategory[];
  locales: BlogLocale[];
  capabilities: BlogCapabilities;
  backHref: string;
  onChanged: () => void;
}
function BlogCategoriesPageContent({
  getPublicPath,
  client: suppliedClient,
  categories: suppliedCategories,
  locales,
  capabilities,
  backHref,
  onChanged,
  blockedNavigation,
  onNavigationStateChange,
  labels: overrides,
  linkComponent: BlogLink = Link,
  className,
}: BlogCategoriesPageProps) {
  const labels = { ...blogsLabels, ...overrides };
  const optimistic = useOptimisticAction(suppliedCategories, suppliedClient);
  const categories = optimistic.value;
  const run = useRef(optimistic.run);
  useLayoutEffect(() => {
    run.current = optimistic.run;
  });
  const client = useMemo<BlogsClient>(
    () => ({
      ...suppliedClient,
      saveCategory: (input) => {
        const id = input.id ?? `pending-${crypto.randomUUID()}`;
        let category: BlogCategory = { ...input, id, version: input.version ?? 0 };
        return run.current(
          (rows) =>
            input.id ? rows.map((row) => (row.id === id ? category : row)) : [...rows, category],
          async () => {
            category = await suppliedClient.saveCategory(input);
            return category;
          },
        );
      },
      deleteCategory: (input) =>
        run.current(
          (rows) => rows.filter((row) => row.id !== input.id),
          () => suppliedClient.deleteCategory(input),
        ),
    }),
    [suppliedClient],
  );
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <CategoryManager
      categories={categories.map((category) => ({
        id: category.id,
        parentId: category.parentId,
        name: Object.values(category.translations)[0]?.name ?? "",
        disabled: category.id.startsWith("pending-"),
      }))}
      selectedId={selected}
      onSelect={setSelected}
      title={labels.categories}
      backLabel={labels.back}
      backHref={backHref}
      linkComponent={BlogLink}
      onCreate={capabilities.manageCategories ? () => setSelected(null) : undefined}
      createLabel={labels.createAction ?? labels.newCategory}
      disabled={optimistic.pending}
      className={className}
      feedback={<Feedback message={optimistic.error ? labels.error : undefined} error />}
    >
      <BlogCategoryEditor
        getPublicPath={getPublicPath}
        blockedNavigation={blockedNavigation}
        onNavigationStateChange={onNavigationStateChange}
        key={selected ?? "new"}
        category={
          categories.find((c) => c.id === selected) ??
          suppliedCategories.find((c) => c.id === selected)
        }
        categories={categories}
        locales={locales}
        client={client}
        disabled={!capabilities.manageCategories}
        labels={labels}
        onSaved={(category, leaving) => {
          if (!leaving) setSelected(category.id);
          onChanged();
        }}
        onDeleted={() => {
          setSelected(null);
          onChanged();
        }}
      />
    </CategoryManager>
  );
}
export function BlogsPage(props: BlogsPageProps) {
  const owner = useMemo(
    () => ({ client: props.client, search: props.search, page: props.data.page }),
    [props.client, props.search, props.data.page],
  );
  return (
    <ActionToastProvider>
      <BlogEditorClient value={owner}>
        <BlogsPageContent {...props} />
      </BlogEditorClient>
    </ActionToastProvider>
  );
}

export function BlogNewPage(props: BlogNewPageProps) {
  return (
    <ActionToastProvider>
      <BlogNewPageContent {...props} />
    </ActionToastProvider>
  );
}

export function BlogCategoriesPage(props: BlogCategoriesPageProps) {
  return (
    <ActionToastProvider>
      <BlogCategoriesPageContent {...props} />
    </ActionToastProvider>
  );
}
