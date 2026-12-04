import { createFileRoute } from "@tanstack/react-router";
import { PencilIcon, PlusIcon, RefreshCwIcon, Trash2Icon } from "lucide-react";
import { useRef, useState } from "react";
import { z } from "zod";

import { IconButton } from "@/components/buttons";
import { DataTable, tableColumn } from "@/components/data-table";
import { LoadingBadge } from "@/components/loading-indicator";
import { NativeSelect } from "@/components/native-select";
import { blogsLabels } from "@/components/plugins/blogs/labels";
import { blogDefaultSort, blogStatuses } from "@/components/plugins/blogs/types";
import { blogStatusClass } from "@/components/plugins/blogs/ui";
import { ErrorBadge } from "@/components/status";
import { TablePagination } from "@/components/table-pagination";
import { matchesTableSearch, TableSearch } from "@/components/table-search";
import { TableSelectionCheckbox, useTableSelection } from "@/components/table-selection";
import { TableSortHeader, useTableSort } from "@/components/table-sort";
import { TableStatusFilter, tableStatusBadgeClass } from "@/components/table-status-filter";
import { cn } from "@/components/utils/cn";
import { initialSortDirection, sortTableRows } from "@/components/utils/table-sort-state";
import {
  tableActionCellClass,
  tableActionHeaderClass,
  tableActionsClass,
  tableCellClass,
  tableClass,
  tablePanelClass,
  tableRowClass,
} from "@/components/utils/table-styles";
import { LivePreview } from "@/showroom/live-preview";
import { ShowroomLink as Link } from "@/showroom/routing";
import { showroomHead } from "@/showroom/seo";
import { ShowroomItemPreview } from "@/showroom/showroom-item-preview";
import { ShowroomIntro, ShowroomPreview } from "@/showroom/showroom-preview";

const statusOptions = blogStatuses.map((value) => ({
  value,
  label: blogsLabels[value],
  className: blogStatusClass[value],
}));

const posts = (
  [
    ["Make room for better ideas", "published"],
    ["A quieter kind of productivity", "draft"],
    ["Notes from our workbench", "changed"],
    ["An idea for tomorrow", "draft"],
    ["Working together", "published"],
    ["A fresh perspective", "draft"],
    ["Small improvements", "changed"],
  ] as const
).map(([title, status], index) => ({
  id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
  title,
  author: ["Alex Morgan", "Zoë Martin", "Sam Rivera"][index % 3],
  category: ["Ideas", "Studio notes", "Working together"][index % 3],
  status,
  updatedAt: `2026-09-${String(10 - index).padStart(2, "0")}T00:00:00.000Z`,
}));

const postSortField = z.enum({
  Title: "title",
  Author: "author",
  Category: "category",
  Status: "status",
  Updated: "updatedAt",
});
const postSortFields = postSortField.options;
const postSortQuery = z.object({
  sort: postSortField,
  direction: z.enum(["asc", "desc"]).optional(),
});
const searchSchema = z.object({
  q: z.string().optional().catch(undefined),
  postStatus: z.enum(blogStatuses).optional().catch(undefined),
  postPage: z.number().int().min(1).optional().catch(undefined),
  cursor: z.number().int().min(0).max(2).optional().catch(undefined),
});

function TablePaginationExample() {
  const {
    q: search = "",
    postStatus,
    postPage: requestedPage = 1,
    cursor = 0,
    sort: field,
    direction,
  } = Route.useSearch();
  const navigate = Route.useNavigate();
  const headers = useTableSort(
    {
      sort: field && direction ? { field, direction } : undefined,
      onSortChange: (next, source) => {
        const isDefault =
          next.field === blogDefaultSort.field && next.direction === blogDefaultSort.direction;
        void navigate({
          search: (previous) => ({
            ...previous,
            sort: isDefault ? undefined : next.field,
            direction: isDefault ? undefined : next.direction,
            postPage: source === "restore" ? previous.postPage : undefined,
          }),
          hash: true,
          resetScroll: false,
          replace: source === "restore",
        });
      },
    },
    blogDefaultSort,
    undefined,
    { key: "table-pagination-posts", fields: postSortFields },
  );
  const setPage = (page: number) =>
    void navigate({
      search: (previous) => ({ ...previous, postPage: page === 1 ? undefined : page }),
      hash: true,
      resetScroll: false,
    });
  const setSearch = (value: string) =>
    void navigate({
      search: (previous) => ({ ...previous, q: value || undefined, postPage: undefined }),
      replace: true,
      hash: true,
      resetScroll: false,
    });
  const setStatus = (value: (typeof blogStatuses)[number] | undefined) =>
    void navigate({
      search: (previous) => ({ ...previous, postStatus: value, postPage: undefined }),
      hash: true,
      resetScroll: false,
    });
  const returnFocus = useRef<HTMLHeadingElement>(null);
  const [state, setState] = useState("ready");
  const disabled = state === "loading" || state === "error";
  const orderedPosts = sortTableRows(
    state === "empty"
      ? []
      : posts.filter(
          (post) =>
            (!postStatus || post.status === postStatus) && matchesTableSearch(search, post.title),
        ),
    headers.value ?? blogDefaultSort,
    (post, column) => (column === "status" ? blogsLabels[post.status] : post[column]),
    (post) => post.id,
  );
  const total = orderedPosts.length;
  const pageCount = Math.max(1, Math.ceil(total / 3));
  const page = Math.min(requestedPage, pageCount);
  const pagePosts = orderedPosts.slice((page - 1) * 3, page * 3);
  const selection = useTableSelection(
    pagePosts,
    JSON.stringify([search, postStatus, page, headers.value ?? blogDefaultSort, state]),
  );
  return (
    <ShowroomPreview
      navigation={<Link href="/table-search">Independent table searches</Link>}
      controls={
        <div className="grid gap-2 text-sm">
          <label htmlFor="factory-pagination-state">Table state</label>
          <NativeSelect
            id="factory-pagination-state"
            value={state}
            onChange={(event) => {
              setState(event.target.value);
              setPage(1);
            }}
          >
            <option value="ready">Ready</option>
            <option value="loading">Loading</option>
            <option value="empty">Empty</option>
            <option value="error">Error</option>
          </NativeSelect>
        </div>
      }
    >
      <ShowroomIntro title="Table search, filtering, sorting & pagination">
        Posts start with the most recently updated. Searching, filtering or sorting returns to the
        first page. Selection applies to the current page. Post actions are shown for illustration.
      </ShowroomIntro>
      <div className="space-y-8">
        <LivePreview title="Blog posts" item="@forge/data-table">
          <div className="min-w-0 space-y-6 p-4 sm:px-8">
            <section
              className={tablePanelClass}
              aria-label="Blog posts"
              aria-busy={state === "loading"}
            >
              <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <h2 ref={returnFocus} tabIndex={-1} className="font-semibold">
                  Blog posts
                </h2>
                <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-2">
                  <TableSearch value={search} onValueChange={setSearch} label="Search blog posts" />
                  <TableStatusFilter
                    status={postStatus}
                    options={statusOptions}
                    onChange={setStatus}
                  />
                </div>
              </header>
              <section
                className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-ring"
                aria-label="Scrollable blog posts"
              >
                <DataTable
                  className={cn(tableClass, "min-w-[56rem]")}
                  data={pagePosts}
                  getRowId={(post) => post.id}
                  columns={[
                    tableColumn(
                      "select",
                      <th scope="col" className="w-10 p-2">
                        <TableSelectionCheckbox
                          label="Select all posts on this page"
                          checked={selection.all}
                          mixed={selection.mixed}
                          disabled={disabled || !pagePosts.length}
                          onChange={selection.toggleAll}
                        />
                      </th>,
                    ),
                    ...Object.entries(postSortField.enum).map(([label, column]) =>
                      tableColumn(
                        column,
                        <TableSortHeader field={column} label={label} {...headers} />,
                      ),
                    ),
                    tableColumn(
                      "actions",
                      <th scope="col" className={tableActionHeaderClass}>
                        <div className={tableActionsClass}>
                          <span className="sr-only">Actions</span>
                          <IconButton label="Create post" disabled>
                            <PlusIcon className="size-4 shrink-0" aria-hidden="true" />
                          </IconButton>
                          <IconButton
                            label={`Delete selected posts (${selection.selected.length})`}
                            disabled
                          >
                            <Trash2Icon className="size-4 shrink-0" aria-hidden="true" />
                          </IconButton>
                        </div>
                      </th>,
                    ),
                  ]}
                  headerRowClassName={tableRowClass}
                  beforeRows={
                    total === 0 && (
                      <tr>
                        <td colSpan={7} className={tableCellClass}>
                          <output>{state === "empty" ? "No posts." : "No matches."}</output>
                        </td>
                      </tr>
                    )
                  }
                >
                  {(post) => (
                    <tr className={tableRowClass}>
                      <td className="w-10 p-2">
                        <TableSelectionCheckbox
                          label={`Select ${post.title}`}
                          checked={selection.isSelected(post.id)}
                          disabled={disabled}
                          onChange={(checked) => selection.toggle(post.id, checked)}
                        />
                      </td>
                      <td className={cn(tableCellClass, "min-w-64 font-medium")}>{post.title}</td>
                      <td className={cn(tableCellClass, "whitespace-nowrap")}>{post.author}</td>
                      <td className={cn(tableCellClass, "whitespace-nowrap")}>{post.category}</td>
                      <td className={tableCellClass}>
                        <span
                          className={cn(
                            tableStatusBadgeClass,
                            "whitespace-nowrap",
                            blogStatusClass[post.status],
                          )}
                        >
                          {blogsLabels[post.status]}
                        </span>
                      </td>
                      <td className={cn(tableCellClass, "whitespace-nowrap")}>
                        <time dateTime={post.updatedAt}>{post.updatedAt.slice(0, 10)}</time>
                      </td>
                      <td className={tableActionCellClass}>
                        <div className={tableActionsClass}>
                          <IconButton label={`Edit ${post.title}`} disabled>
                            <PencilIcon className="size-4 shrink-0" aria-hidden="true" />
                          </IconButton>
                          <IconButton label={`Delete ${post.title}`} disabled>
                            <Trash2Icon className="size-4 shrink-0" aria-hidden="true" />
                          </IconButton>
                        </div>
                      </td>
                    </tr>
                  )}
                </DataTable>
              </section>
              <div className="min-h-12 pt-2 text-sm">
                {state === "loading" && <LoadingBadge label="Loading posts…" />}
                {state === "error" && (
                  <div className="flex flex-wrap items-center gap-2">
                    <ErrorBadge>Could not load posts.</ErrorBadge>
                    <IconButton
                      label="Reload posts"
                      onClick={() => {
                        setState("ready");
                        returnFocus.current?.focus({ preventScroll: true });
                      }}
                    >
                      <RefreshCwIcon aria-hidden="true" />
                    </IconButton>
                  </div>
                )}
              </div>
              <TablePagination
                summary={`${total} ${total === 1 ? "post" : "posts"}`}
                page={page}
                pageCount={pageCount}
                label="Blog post pages"
                previousDisabled={page <= 1}
                nextDisabled={page >= pageCount}
                disabled={disabled}
                onPrevious={() => setPage(page - 1)}
                onNext={() => setPage(page + 1)}
              />
            </section>
          </div>
        </LivePreview>
        <ShowroomItemPreview
          id="factory-cursor-paging"
          title="Cursor paging"
          item="@forge/table-pagination"
        >
          <div className="space-y-2 p-4 sm:px-8">
            <p className="mt-2 text-sm text-muted-foreground">
              Sample batch {cursor + 1} of files. Previous returns one batch at a time, as it does
              in Drive.
            </p>
            <TablePagination
              label="File batches"
              page={cursor + 1}
              previousDisabled={cursor === 0}
              nextDisabled={cursor === 2}
              onPrevious={() =>
                void navigate({
                  search: (previous) => ({
                    ...previous,
                    cursor: cursor === 1 ? undefined : cursor - 1,
                  }),
                  hash: true,
                  resetScroll: false,
                })
              }
              onNext={() =>
                void navigate({
                  search: (previous) => ({ ...previous, cursor: cursor + 1 }),
                  hash: true,
                  resetScroll: false,
                })
              }
            />
          </div>
        </ShowroomItemPreview>
        <ShowroomItemPreview
          id="factory-post-search"
          title="Table search"
          item="@forge/table-search"
        >
          <div className="space-y-2 p-4 sm:px-8">
            <TableSearch label="Search posts by title" value={search} onValueChange={setSearch} />
            <p className="text-sm text-muted-foreground">Matching blog posts: {total}</p>
          </div>
        </ShowroomItemPreview>
        <ShowroomItemPreview id="factory-post-sort" title="Column sorting" item="@forge/table-sort">
          <div className="p-4 sm:px-8">
            <table className={cn(tableClass, "min-w-0")} aria-label="Post title sorting">
              <thead>
                <tr className={tableRowClass}>
                  <TableSortHeader field="title" label="Post title" {...headers} />
                </tr>
              </thead>
              <tbody>
                {pagePosts.map((post) => (
                  <tr key={post.id} className={tableRowClass}>
                    <td className={tableCellClass}>{post.title}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ShowroomItemPreview>
        <ShowroomItemPreview
          id="factory-post-status-filter"
          title="Status filter"
          item="@forge/table-status-filter"
        >
          <div className="space-y-2 p-4 sm:px-8">
            <TableStatusFilter
              label="Filter blog posts by status"
              status={postStatus}
              options={statusOptions}
              onChange={setStatus}
            />
            <p className="text-sm text-muted-foreground">Matching blog posts: {total}</p>
          </div>
        </ShowroomItemPreview>
        <ShowroomItemPreview
          id="factory-post-selection"
          title="Row selection"
          item="@forge/table-selection"
        >
          <div className="flex flex-wrap items-center gap-x-2 px-4 py-2 sm:px-8">
            <TableSelectionCheckbox
              label="Select all visible blog posts"
              checked={selection.all}
              mixed={selection.mixed}
              disabled={disabled || !pagePosts.length}
              onChange={selection.toggleAll}
            />
            <p className="text-sm text-muted-foreground">
              Selected blog posts: {selection.selected.length}
            </p>
          </div>
        </ShowroomItemPreview>
      </div>
    </ShowroomPreview>
  );
}

export const Route = createFileRoute("/table-pagination")({
  validateSearch: (search) => {
    const sort = postSortQuery.safeParse(search).data;
    return {
      ...searchSchema.parse(search),
      sort: sort?.sort,
      direction: sort && (sort.direction ?? initialSortDirection(sort.sort, blogDefaultSort)),
    };
  },
  head: ({ match }) =>
    showroomHead({
      title: "React table search, filtering, sorting and pagination demo",
      description:
        "Search posts, filter by status, sort columns and page through results using numbered or cursor navigation.",
      path: match.pathname,
      noIndex: match.status !== "success",
    }),
  component: TablePaginationExample,
});
