import { Dialog } from "@base-ui/react/dialog";
import { createFileRoute } from "@tanstack/react-router";
import { PencilIcon, RefreshCwIcon } from "lucide-react";
import { useRef, useState } from "react";
import { z } from "zod";

import { useActionToast } from "@/components/action-toast";
import { Button, IconButton } from "@/components/buttons";
import { DataTable, tableColumn } from "@/components/data-table";
import { NativeSelect } from "@/components/native-select";
import { blogDefaultSort } from "@/components/plugins/blogs/types";
import { inputClass, outlineButtonClass } from "@/components/plugins/blogs/ui";
import { RecordDeleteButton, useRecordDeletion } from "@/components/record-deletion";
import { TablePagination } from "@/components/table-pagination";
import { matchesTableSearch, TableSearch } from "@/components/table-search";
import {
  TableBulkDelete,
  TableSelectionCheckbox,
  useTableSelection,
} from "@/components/table-selection";
import { TableSortHeader, useTableSort } from "@/components/table-sort";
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
import { ShowroomLink as Link } from "@/showroom/routing";
import { showroomHead } from "@/showroom/seo";
import { ShowroomIntro, ShowroomPreview } from "@/showroom/showroom-preview";

const initialPosts = [
  "Make room for better ideas",
  "A quieter kind of productivity",
  "Notes from our workbench",
  "An idea for tomorrow",
  "Working together",
  "A fresh perspective",
  "Small improvements",
].map((title, index) => ({
  id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
  title,
  author: ["Alex Morgan", "Zoë Martin", "Sam Rivera"][index % 3],
  category: ["Ideas", "Studio notes", "Working together"][index % 3],
  status: index % 2 === 0 ? "Published" : "Draft",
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
  postPage: z.number().int().min(1).optional().catch(undefined),
  cursor: z.number().int().min(0).max(2).optional().catch(undefined),
});
const titleSchema = z.string().trim().min(1).max(120);

function TablePaginationExample() {
  const {
    q: search = "",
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
  const [posts, setPosts] = useState(initialPosts);
  const [editing, setEditing] = useState<(typeof initialPosts)[number] | null>(null);
  const [title, setTitle] = useState("");
  const [invalid, setInvalid] = useState(false);
  const returnFocus = useRef<HTMLHeadingElement>(null);
  const editTrigger = useRef<HTMLButtonElement | null>(null);
  const notify = useActionToast();
  const [state, setState] = useState("ready");
  const disabled = state === "loading" || state === "error";
  const deletePost = async (id: string) => {
    setPosts((current) => current.filter((post) => post.id !== id));
  };
  const deletion = useRecordDeletion({
    items: posts,
    getName: (post) => post.title,
    onDelete: deletePost,
    label: "Delete post",
    disabled,
    returnFocus,
    labels: {
      deleteDescription: (name) => `Delete “${name}” from this example?`,
      cancel: "Cancel",
      close: "Close",
      confirmDelete: "Delete",
      pending: "Deleting…",
      deleted: "Post deleted",
      actionError: "Could not delete this post. Try again.",
    },
  });
  const orderedPosts = sortTableRows(
    state === "empty"
      ? []
      : deletion.items.filter((post) => matchesTableSearch(search, post.title)),
    headers.value ?? blogDefaultSort,
    (post, column) => post[column],
    (post) => post.id,
  );
  const total = orderedPosts.length;
  const pageCount = Math.max(1, Math.ceil(total / 3));
  const page = Math.min(requestedPage, pageCount);
  const pagePosts = orderedPosts.slice((page - 1) * 3, page * 3);
  const selection = useTableSelection(
    pagePosts,
    JSON.stringify([search, page, headers.value ?? blogDefaultSort, state]),
  );
  const actionsDisabled = disabled || deletion.pending || selection.pending;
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
      <div className="space-y-6">
        <ShowroomIntro title="Table search, sorting & pagination">
          Posts start with the most recently updated. Search or sort to return to the first page.
          Select posts on the current page to delete them together. Sample edits and deletions reset
          on reload.
        </ShowroomIntro>
        <section
          className={tablePanelClass}
          aria-label="Blog posts"
          aria-busy={state === "loading"}
        >
          <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h2 ref={returnFocus} tabIndex={-1} className="font-semibold">
              Blog posts
            </h2>
            <TableSearch
              value={search}
              onValueChange={(value) => {
                void navigate({
                  search: (previous) => ({
                    ...previous,
                    q: value || undefined,
                    postPage: undefined,
                  }),
                  replace: true,
                  hash: true,
                  resetScroll: false,
                });
              }}
              label="Search blog posts"
              className="ml-auto"
            />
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
                      disabled={actionsDisabled || !pagePosts.length}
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
                    <div className="flex justify-end">
                      <span className="sr-only">Actions</span>
                      <TableBulkDelete
                        selection={selection}
                        getName={(post) => post.title}
                        onDelete={(post) => deletePost(post.id)}
                        disabled={disabled || deletion.pending}
                        description="Delete these posts from this example?"
                        labels={{
                          deleteSelected: "Delete selected posts",
                          bulkDeleteTitle: "Delete selected posts?",
                          bulkDeleted: "Selected posts deleted",
                        }}
                      />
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
                      disabled={actionsDisabled}
                      onChange={(checked) => selection.toggle(post.id, checked)}
                    />
                  </td>
                  <td className={cn(tableCellClass, "min-w-64 font-medium")}>{post.title}</td>
                  <td className={cn(tableCellClass, "whitespace-nowrap")}>{post.author}</td>
                  <td className={cn(tableCellClass, "whitespace-nowrap")}>{post.category}</td>
                  <td className={tableCellClass}>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-medium whitespace-nowrap",
                        post.status === "Published"
                          ? "bg-status-success text-status-success-foreground"
                          : "bg-status-not-started text-status-not-started-foreground",
                      )}
                    >
                      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
                      {post.status}
                    </span>
                  </td>
                  <td className={cn(tableCellClass, "whitespace-nowrap")}>
                    <time dateTime={post.updatedAt}>{post.updatedAt.slice(0, 10)}</time>
                  </td>
                  <td className={tableActionCellClass}>
                    <div className={tableActionsClass}>
                      <IconButton
                        label={`Edit ${post.title}`}
                        aria-haspopup="dialog"
                        disabled={actionsDisabled}
                        onClick={(event) => {
                          editTrigger.current = event.currentTarget;
                          setEditing(post);
                          setTitle(post.title);
                          setInvalid(false);
                        }}
                      >
                        <PencilIcon className="size-4 shrink-0" aria-hidden="true" />
                      </IconButton>
                      <RecordDeleteButton
                        label={`Delete ${post.title}`}
                        disabled={actionsDisabled}
                        onClick={(event) => deletion.open(post.id, event.currentTarget)}
                      />
                    </div>
                  </td>
                </tr>
              )}
            </DataTable>
          </section>
          <div className="min-h-12 pt-2 text-sm">
            {state === "loading" && <output>Loading posts…</output>}
            {state === "error" && (
              <div className="flex flex-wrap items-center gap-2">
                <p role="alert" className="text-destructive">
                  Could not load posts.
                </p>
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
            summary={`${total} posts`}
            page={page}
            pageCount={pageCount}
            label="Blog post pages"
            previousDisabled={page <= 1}
            nextDisabled={page >= pageCount}
            disabled={actionsDisabled}
            onPrevious={() => setPage(page - 1)}
            onNext={() => setPage(page + 1)}
          />
        </section>
        <section className={tablePanelClass} aria-label="Cursor paging">
          <h2 className="font-semibold">Cursor paging</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Sample batch {cursor + 1} of files. Previous returns one batch at a time, as it does in
            Drive.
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
        </section>
        {deletion.dialog}
        <Dialog.Root
          open={editing !== null}
          onOpenChange={(open) => {
            if (!open) setEditing(null);
          }}
        >
          <Dialog.Portal>
            <Dialog.Backdrop className="fixed inset-0 z-50 bg-foreground/30" />
            <Dialog.Popup
              finalFocus={() =>
                editTrigger.current?.isConnected ? editTrigger.current : returnFocus.current
              }
              className={cn(
                tablePanelClass,
                "fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2",
              )}
            >
              <Dialog.Title className="text-lg font-semibold">Edit post</Dialog.Title>
              <form
                className="mt-5 space-y-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  const parsed = titleSchema.safeParse(title);
                  if (!parsed.success) {
                    setInvalid(true);
                    return;
                  }
                  const updatedAt = new Date().toISOString();
                  setPosts((current) =>
                    current.map((post) =>
                      post.id === editing?.id ? { ...post, title: parsed.data, updatedAt } : post,
                    ),
                  );
                  setEditing(null);
                  notify("Post updated");
                }}
              >
                <div className="space-y-2">
                  <label htmlFor="factory-pagination-title" className="text-sm font-medium">
                    Title <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="factory-pagination-title"
                    className={inputClass}
                    required
                    maxLength={120}
                    value={title}
                    aria-invalid={invalid}
                    aria-describedby={invalid ? "factory-pagination-title-error" : undefined}
                    onChange={(event) => {
                      setTitle(event.target.value);
                      setInvalid(false);
                    }}
                  />
                  {invalid && (
                    <p
                      id="factory-pagination-title-error"
                      role="alert"
                      className="text-sm text-destructive"
                    >
                      Enter a title.
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <Dialog.Close className={outlineButtonClass}>Cancel</Dialog.Close>
                  <Button variant="primary" type="submit">
                    Save changes
                  </Button>
                </div>
              </form>
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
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
      title: "React table search, sorting and pagination demo",
      description:
        "Sort React table columns, search posts and page through results with keyboard controls and numbered or cursor navigation.",
      path: match.pathname,
      noIndex: match.status !== "success",
    }),
  component: TablePaginationExample,
});
