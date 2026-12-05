"use client";
import { Toast } from "@base-ui/react/toast";
import {
  RefreshCwIcon,
  DownloadIcon,
  FileIcon,
  FolderIcon,
  FolderOpenIcon,
  Link2Icon,
  PencilIcon,
  Trash2Icon,
  UploadIcon,
} from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { ActionToastProvider, useActionToast } from "@/components/action-toast";
import { BreadcrumbLink, BreadcrumbSlash } from "@/components/back-link";
import { Button, IconButton } from "@/components/buttons";
import { DataTable, tableColumn } from "@/components/data-table";
import { IconTooltip } from "@/components/icon-tooltip";
import { Link } from "@/components/link";
import { LoadingTableRows } from "@/components/loading-indicator";
import { DriveBulkDelete } from "@/components/plugins/drive/bulk-delete";
import { DriveFolderMenu } from "@/components/plugins/drive/folder-menu";
import { DriveFolderTree } from "@/components/plugins/drive/folder-tree";
import { driveLabels } from "@/components/plugins/drive/labels";
import { useDriveRecovery } from "@/components/plugins/drive/recovery";
import {
  DRIVE_SORT_FIELDS,
  DRIVE_FILE_SORT_FIELDS,
  driveDefaultSort,
  type DriveSort,
  type DriveFileSortField,
} from "@/components/plugins/drive/types";
import type {
  DriveBrowserProps,
  DriveClient,
  DriveEntry,
  DrivePageProps,
  DriveSpace,
} from "@/components/plugins/drive/types";
import {
  buttonClass,
  DriveFeedback,
  DriveFolderIcon,
  DriveModified,
  DriveOwner,
  DriveSize,
  DriveToasts,
  DriveMutationOwner,
  DriveTitle,
  EntryDialog,
  iconButtonClass,
  messageFor,
} from "@/components/plugins/drive/ui";
import { useDriveListing, useDriveTableOrder } from "@/components/plugins/drive/use-listing";
import { useUploads } from "@/components/plugins/drive/use-uploads";
import {
  DEFAULT_MAX_FILE_BYTES,
  DriveError,
  safeDownloadUrl,
  scopeKey,
} from "@/components/plugins/drive/utils";
import { sidebarNavActiveClass, sidebarNavItemClass } from "@/components/sidebar-navigation";
import { LoadingBadge } from "@/components/status";
import { SubpageSidebar } from "@/components/subpage-sidebar";
import { TablePagination } from "@/components/table-pagination";
import { TableSearch } from "@/components/table-search";
import { TableSelectionCheckbox, useTableSelection } from "@/components/table-selection";
import { TableSortHeader } from "@/components/table-sort";
import { cn } from "@/components/utils/cn";
import {
  tableActionCellClass,
  tableActionHeaderClass,
  tableActionsClass,
  tableCellClass,
  tableClass,
  tableHeaderClass,
  tablePageClass,
  tablePanelClass,
  tableRowClass,
} from "@/components/utils/table-styles";
import { retainRemovedItems, useOptimisticAction } from "@/components/utils/use-optimistic-action";

export type * from "@/components/plugins/drive/types";
export type { DriveLabels } from "@/components/plugins/drive/labels";
export type { DriveTransfer } from "@/components/plugins/drive/transfer";
export { transferDriveUpload } from "@/components/plugins/drive/transfer";
export { DriveError, DEFAULT_MAX_FILE_BYTES } from "@/components/plugins/drive/utils";

export function DrivePage({
  client,
  getSpaceHref,
  labels: overrides,
  linkComponent: HostLink = Link,
  className,
  locale,
  ...sortProps
}: DrivePageProps) {
  const labels = { ...driveLabels, ...overrides };
  const [search, setSearch] = useState("");
  const { order, sort, cursors, cursor, setCursors } = useDriveTableOrder<DriveSort["field"]>(
    sortProps,
    driveDefaultSort,
    { key: "spaces", fields: DRIVE_SORT_FIELDS },
  );
  const [revision, setRevision] = useState(0);
  const load = useCallback(
    (signal: AbortSignal) => client.listSpaces({ search, cursor, sort, signal }),
    [client, search, cursor, sort],
  );
  const { data, loading, error } = useDriveListing(load, revision);
  return (
    <section className={cn(tablePageClass, "text-foreground", className)} aria-label={labels.title}>
      <div className={cn(tablePanelClass, "space-y-5")} aria-busy={loading}>
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-base font-semibold">{labels.title}</h1>
            {labels.description && (
              <p className="mt-2 text-sm text-muted-foreground">{labels.description}</p>
            )}
          </div>
          <div className="ml-auto flex items-center gap-2">
            <TableSearch
              value={search}
              label={labels.searchSpaces}
              clearLabel={labels.clearSearch}
              onValueChange={(value) => {
                setSearch(value);
                setCursors([]);
              }}
            />
            <IconButton
              label={labels.refreshListing}
              disabled={loading}
              onClick={() => setRevision((value) => value + 1)}
            >
              <RefreshCwIcon className="size-4" aria-hidden="true" />
            </IconButton>
          </div>
        </header>
        <div className="relative overflow-x-auto">
          <DataTable
            aria-label={labels.spaces}
            className={cn(tableClass, "min-w-[44rem]")}
            data={data?.items ?? []}
            getRowId={(space) => scopeKey(space.scope)}
            columns={[
              tableColumn("name", <TableSortHeader {...order} field="name" label={labels.name} />),
              tableColumn(
                "updatedAt",
                <TableSortHeader {...order} field="updatedAt" label={labels.modified} />,
              ),
              tableColumn("size", <TableSortHeader {...order} field="size" label={labels.size} />),
              tableColumn(
                "owner",
                <TableSortHeader {...order} field="owner" label={labels.owner} />,
              ),
              tableColumn(
                "actions",
                <th scope="col" className={tableActionHeaderClass}>
                  <span className="sr-only">{labels.actions}</span>
                </th>,
              ),
            ]}
            caption={
              loading &&
              !!data?.items.length && (
                <caption className="caption-bottom py-2 text-end">
                  <LoadingBadge label={labels.loading} />
                </caption>
              )
            }
            headerRowClassName={tableRowClass}
            bodyClassName="[&_tr:last-child]:border-0"
            beforeRows={
              loading && !data?.items.length && !error ? (
                <LoadingTableRows columns={5} label={labels.loading} />
              ) : (
                (!!error || !data?.items.length) && (
                  <tr>
                    <td colSpan={5} className={cn(tableCellClass, "py-8")}>
                      <div className="flex flex-wrap items-center gap-2">
                        <DriveFeedback
                          message={error ? messageFor(error, labels) : labels.emptySpaces}
                          error={!!error}
                        />
                        {!!error && (
                          <Button
                            variant="secondary"
                            onClick={() => setRevision((value) => value + 1)}
                          >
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
            {(space) => (
              <tr className={tableRowClass}>
                <td className={tableCellClass}>
                  <HostLink
                    href={getSpaceHref(space)}
                    className={cn(buttonClass, "group/drive-folder -ml-3 justify-start text-left")}
                  >
                    <DriveFolderIcon />
                    <span className="max-w-72 truncate" title={space.name}>
                      {space.name}
                    </span>
                  </HostLink>
                  {!Object.entries(space.capabilities).some(
                    ([key, value]) => key !== "download" && value,
                  ) && (
                    <span className="block text-xs text-muted-foreground">{labels.readOnly}</span>
                  )}
                </td>
                <td className={cn(tableCellClass, "whitespace-nowrap text-muted-foreground")}>
                  <DriveModified
                    value={space.updatedAt}
                    locale={locale}
                    fallback={labels.unavailable}
                  />
                </td>
                <td className={cn(tableCellClass, "whitespace-nowrap text-muted-foreground")}>
                  <DriveSize value={space.size} locale={locale} fallback={labels.unavailable} />
                </td>
                <td className={cn(tableCellClass, "text-muted-foreground")}>
                  <DriveOwner owner={space.owner} fallback={labels.unavailable} />
                </td>
                <td className={tableActionCellClass}>
                  <div className={tableActionsClass}>
                    <IconTooltip label={`${labels.openFolder}: ${space.name}`}>
                      <HostLink
                        href={getSpaceHref(space)}
                        className={iconButtonClass}
                        aria-label={`${labels.openFolder}: ${space.name}`}
                      >
                        <FolderOpenIcon className="size-4 shrink-0" aria-hidden="true" />
                      </HostLink>
                    </IconTooltip>
                    {space.href ? (
                      <IconTooltip label={`${labels.openRecord}: ${space.name}`}>
                        <HostLink
                          href={space.href}
                          className={iconButtonClass}
                          aria-label={`${labels.openRecord}: ${space.name}`}
                        >
                          <Link2Icon className="size-4 shrink-0" aria-hidden="true" />
                        </HostLink>
                      </IconTooltip>
                    ) : (
                      <IconButton disabled label={`${labels.openRecord}: ${space.name}`}>
                        <Link2Icon className="size-4 shrink-0" aria-hidden="true" />
                      </IconButton>
                    )}
                  </div>
                </td>
              </tr>
            )}
          </DataTable>
        </div>
        <TablePagination
          label={labels.title}
          page={cursors.length + 1}
          previousLabel={labels.previous}
          nextLabel={labels.next}
          previousDisabled={cursors.length === 0}
          nextDisabled={!!error || !data?.nextCursor}
          disabled={loading || !!error}
          onPrevious={() => setCursors(cursors.slice(0, -1))}
          onNext={() => {
            if (data?.nextCursor) setCursors([...cursors, data.nextCursor]);
          }}
        />
      </div>
    </section>
  );
}

export function DriveBrowser(props: DriveBrowserProps) {
  const { type, id } = props.scope;
  const scope = useMemo(() => ({ type, id }), [type, id]);
  const owner = useMemo(
    () => ({ client: props.client, scope, parentId: props.parentId }),
    [props.client, scope, props.parentId],
  );
  return (
    <ActionToastProvider key={scopeKey(scope)} closeLabel={props.labels?.close}>
      <DriveMutationOwner value={owner}>
        <Browser {...props} scope={scope} />
      </DriveMutationOwner>
    </ActionToastProvider>
  );
}
function Browser({
  client,
  scope,
  parentId = null,
  getFolderHref,
  backHref,
  onRenameSpace,
  onViewChange,
  refreshVersion = 0,
  transferUpload,
  onSelectFile,
  isSelectableFile,
  selectFileLabel = "Select file",
  uploadAccept,
  labels: overrides,
  linkComponent: HostLink = Link,
  locale,
  className,
  trashOrder,
  trashView: controlledTrashView,
  onTrashViewChange,
  ...sortProps
}: DriveBrowserProps) {
  const labels = useMemo(() => ({ ...driveLabels, ...overrides }), [overrides]);
  const [search, setSearch] = useState("");
  const { order, sort, cursors, cursor, setCursors } = useDriveTableOrder<DriveFileSortField>(
    sortProps,
    driveDefaultSort,
    { key: "files", fields: DRIVE_FILE_SORT_FIELDS },
  );
  const [localRevision, setRevision] = useState(0);
  const revision = localRevision + refreshVersion;
  const [localTrashView, setLocalTrashView] = useState(false);
  const trashView = onTrashViewChange ? !!controlledTrashView : localTrashView;
  const setTrashView = onTrashViewChange ?? setLocalTrashView;
  const [foldersLoading, setFoldersLoading] = useState(true);
  const trashEnabled = !!(client.listTrash && client.trashEntry && client.restoreEntry);
  const load = useCallback(
    async (signal: AbortSignal) => ({
      ...(await client.listEntries({ scope, parentId, search, cursor, sort, signal })),
      parentId,
    }),
    [client, scope, parentId, search, cursor, sort],
  );
  const listing = useDriveListing(load, revision);
  const { loading, error } = listing;
  const mutationScope = useMemo(
    () => ({ client, scope, parentId, search, cursor, sort }),
    [client, scope, parentId, search, cursor, sort],
  );
  const folderData = useMemo(
    () =>
      listing.data && listing.data.parentId !== parentId
        ? { ...listing.data, items: [], breadcrumbs: [] }
        : listing.data,
    [listing.data, parentId],
  );
  const optimistic = useOptimisticAction(folderData, mutationScope);
  const data = optimistic.value;
  const [feedback, setFeedback] = useState<{ message: string; error?: boolean }>();
  const toastManager = Toast.useToastManager();
  const notify = useActionToast();
  const [downloading, setDownloading] = useState(false);
  const downloadLock = useRef(false);
  const downloadController = useRef<AbortController | null>(null);
  useEffect(() => () => downloadController.current?.abort(), [parentId]);
  const fileInput = useRef<HTMLInputElement>(null);
  const uploadDestination = useRef(parentId);
  useLayoutEffect(() => {
    uploadDestination.current = parentId;
  }, [parentId]);
  const menuTrigger = useRef<HTMLElement | null>(null);
  const [folderAction, setFolderAction] = useState<{
    entry: DriveEntry | DriveSpace;
    action: "create" | "rename" | "duplicate" | "trash";
  }>();
  const [previousClient, setPreviousClient] = useState(client);
  if (previousClient !== client) {
    setPreviousClient(client);
    if (folderAction?.action !== "trash") setFolderAction(undefined);
  }
  const [removedFolder, setRemovedFolder] = useState<DriveEntry>();
  const [previousParentId, setPreviousParentId] = useState(parentId);
  if (previousParentId !== parentId) {
    setPreviousParentId(parentId);
    setSearch("");
    setCursors([]);
    setLocalTrashView(false);
    setFeedback(undefined);
    setFolderAction(undefined);
    setRemovedFolder(undefined);
  }
  const refresh = () => {
    setRevision((value) => value + 1);
  };
  const queue = useUploads(client, scope, parentId, refresh, transferUpload);
  const capabilities = data?.space.capabilities;
  const selectable = capabilities?.delete
    ? (data?.items ?? []).filter((entry) => !entry.id.startsWith("pending-"))
    : [];
  const selection = useTableSelection(
    selectable,
    JSON.stringify([scope, parentId, search, cursor, sort, trashView]),
  );
  const reportedView = useRef<{ callback: DriveBrowserProps["onViewChange"]; key: string } | null>(
    null,
  );
  useLayoutEffect(() => {
    if (!onViewChange) return;
    const view = {
      scope,
      parentId,
      search,
      trash: trashView,
      selected: selection.selected.map(({ id, name, kind }) => ({ id, name, kind })),
    };
    const key = JSON.stringify(view);
    // Selection arrays are rebuilt on render; host state must not cause a reporting loop.
    if (reportedView.current?.callback === onViewChange && reportedView.current.key === key) return;
    reportedView.current = { callback: onViewChange, key };
    onViewChange(view);
  }, [onViewChange, scope, parentId, search, trashView, selection.selected]);
  useLayoutEffect(
    () => () => {
      reportedView.current = null;
      onViewChange?.(undefined);
    },
    [onViewChange],
  );
  const actionsDisabled =
    loading || !!error || optimistic.pending || selection.pending || !!removedFolder;
  const canDrop = !actionsDisabled && !!capabilities?.upload && !trashView;
  const dragDepth = useRef(0);
  const [dragActive, setDragActive] = useState(false);
  useEffect(() => {
    const clearDrag = () => {
      dragDepth.current = 0;
      setDragActive(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") clearDrag();
    };
    clearDrag();
    if (!canDrop) return;
    window.addEventListener("drop", clearDrag);
    window.addEventListener("dragend", clearDrag);
    window.addEventListener("blur", clearDrag);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("drop", clearDrag);
      window.removeEventListener("dragend", clearDrag);
      window.removeEventListener("blur", clearDrag);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [canDrop]);
  const actionClient: DriveClient = {
    ...client,
    rename: (input) =>
      optimistic.run(
        (current) =>
          current && {
            ...current,
            items: current.items.map((row) =>
              row.id === input.entryId ? { ...row, name: input.name } : row,
            ),
            breadcrumbs: current.breadcrumbs.map((row) =>
              row.id === input.entryId ? { ...row, name: input.name } : row,
            ),
          },
        () => client.rename(input),
      ),
    createFolder: (input) => {
      const entry: DriveEntry = {
        id: `pending-${crypto.randomUUID()}`,
        parentId: input.parentId,
        kind: "folder",
        name: input.name,
        size: 0,
        contentType: "",
        updatedAt: new Date().toISOString(),
        state: "ready",
      };
      return optimistic.run(
        (current) =>
          current && input.parentId === parentId
            ? { ...current, items: [...current.items, entry] }
            : current,
        () => client.createFolder(input),
      );
    },
    deleteEntry: (input) =>
      optimistic.run(
        (current) =>
          current && { ...current, items: current.items.filter((row) => row.id !== input.entryId) },
        () => client.deleteEntry(input),
      ),
    trashEntry:
      client.trashEntry &&
      ((input) =>
        optimistic.run(
          (current) =>
            current && {
              ...current,
              items: current.items.filter((row) => row.id !== input.entryId),
            },
          () => client.trashEntry!(input),
        )),
  };
  const renameSpace =
    onRenameSpace &&
    ((name: string) =>
      optimistic.run(
        (current) => current && { ...current, space: { ...current.space, name } },
        () => onRenameSpace(name),
      ));
  const recovery = useDriveRecovery({
    client,
    scope,
    parentId,
    labels,
    locale,
    visible: trashView,
    trashOrder,
    refreshKey: revision,
    onChanged: refresh,
    onDeleted: (entry) => {
      if (data?.breadcrumbs.some((crumb) => crumb.id === entry.id)) setRemovedFolder(entry);
      setFeedback(undefined);
    },
    onUndo: (entry, restore) =>
      optimistic.run(
        (current) =>
          current && {
            ...current,
            items:
              entry.parentId !== parentId || current.items.some((row) => row.id === entry.id)
                ? current.items
                : [...current.items, entry],
          },
        restore,
      ),
    onUndoRestored: () => setRemovedFolder(undefined),
    onOpenTrash: () => setTrashView(true),
  });
  const deleted = (entry: DriveEntry) => recovery.deleted(entry, !!capabilities?.restore);
  async function download(entry: DriveEntry | DriveSpace) {
    if (actionsDisabled || downloadLock.current) return;
    downloadLock.current = true;
    const controller = new AbortController();
    downloadController.current = controller;
    setDownloading(true);
    setFeedback(undefined);
    try {
      await toastManager
        .promise(
          (async () => {
            const file = "kind" in entry && entry.kind === "file" ? entry : undefined;
            let result: { url: string };
            if (file) {
              result = await client.getDownload({ scope, entryId: file.id });
              controller.signal.throwIfAborted();
            } else {
              const archive = await import("@/components/plugins/drive/download").then(
                ({ downloadFolder }) => downloadFolder(client, scope, entry, controller.signal),
              );
              controller.signal.throwIfAborted();
              result = { url: URL.createObjectURL(archive) };
            }
            const url = safeDownloadUrl(result.url);
            if (!url) throw new DriveError("INVALID");
            const anchor = document.createElement("a");
            anchor.href = url;
            anchor.download = file ? entry.name : `${entry.name}.zip`;
            anchor.rel = "noopener";
            document.body.append(anchor);
            anchor.click();
            anchor.remove();
            if (!file) setTimeout(() => URL.revokeObjectURL(url), 60_000);
          })(),
          {
            loading: { title: labels.loading, data: { closeLabel: labels.close } },
            success: { title: labels.downloading },
            error: (reason) => ({ title: messageFor(reason, labels), timeout: 0 }),
          },
        )
        .catch(() => undefined);
    } finally {
      downloadLock.current = false;
      downloadController.current = null;
      setDownloading(false);
    }
  }
  function renderFolderMenu(entry: DriveEntry | DriveSpace, disabled = false) {
    return (
      <DriveFolderMenu
        entry={entry}
        client={client}
        capabilities={
          "kind" in entry ? capabilities : { ...entry.capabilities, rename: !!onRenameSpace }
        }
        trashEnabled={trashEnabled}
        labels={labels}
        disabled={disabled || actionsDisabled}
        downloading={downloading}
        onDownload={(entry) => void download(entry)}
        onUpload={(folder, directory) => {
          uploadDestination.current = "kind" in folder ? folder.id : null;
          if (fileInput.current) {
            fileInput.current.webkitdirectory = directory;
            fileInput.current.click();
          }
        }}
        onAction={(entry, action, trigger) => {
          menuTrigger.current = trigger;
          setFolderAction({ entry, action });
        }}
      />
    );
  }
  return (
    <section className={cn("space-y-5 text-foreground", className)} aria-label={labels.title}>
      {capabilities?.upload && (
        <input
          ref={fileInput}
          type="file"
          accept={uploadAccept}
          multiple
          hidden
          disabled={actionsDisabled}
          onChange={(event) => {
            const directory = event.currentTarget.webkitdirectory;
            if (
              !actionsDisabled &&
              event.target.files &&
              data &&
              (!directory || (capabilities.createFolder && client.prepareFolderUpload))
            )
              queue.add(
                Array.from(event.target.files),
                data.maxFileBytes,
                uploadDestination.current,
                directory,
              );
            event.target.value = "";
            event.currentTarget.webkitdirectory = false;
          }}
        />
      )}
      {folderAction && (
        <EntryDialog
          client={actionClient}
          scope={scope}
          parentId={
            "kind" in folderAction.entry
              ? folderAction.action === "create"
                ? folderAction.entry.id
                : folderAction.entry.parentId
              : null
          }
          entry={
            folderAction.action !== "create" && "kind" in folderAction.entry
              ? folderAction.entry
              : undefined
          }
          space={
            folderAction.action === "rename" && !("kind" in folderAction.entry)
              ? folderAction.entry
              : undefined
          }
          onRenameSpace={renameSpace}
          labels={labels}
          deleting={folderAction.action === "trash"}
          trashing={folderAction.action === "trash"}
          duplicating={folderAction.action === "duplicate"}
          onClose={() => setFolderAction(undefined)}
          returnFocus={menuTrigger}
          refresh={() => {
            if (folderAction.action === "trash" && "kind" in folderAction.entry)
              deleted(folderAction.entry);
            else {
              refresh();
              setFeedback(undefined);
              notify(folderAction.action === "duplicate" ? labels.duplicated : labels.saved);
            }
          }}
        />
      )}
      {(backHref || parentId || onRenameSpace) && (
        <div className="flex min-h-10 items-start justify-between gap-3 md:min-h-8">
          <nav aria-label={labels.breadcrumbs} className="min-w-0">
            <ol className="flex flex-wrap items-center gap-2 text-sm">
              {backHref && (
                <li className="flex min-w-0 items-center gap-2">
                  <BreadcrumbLink linkComponent={HostLink} href={backHref}>
                    {labels.title}
                  </BreadcrumbLink>
                  <BreadcrumbSlash />
                </li>
              )}
              {[
                { id: null, name: data?.space.name ?? labels.title },
                ...(data?.breadcrumbs ?? []),
              ].map((crumb) => (
                <li key={crumb.id ?? "root"} className="flex max-w-full min-w-0 items-center gap-2">
                  {crumb.id === parentId ? (
                    <DriveTitle
                      name={crumb.name}
                      disabled={actionsDisabled}
                      labels={labels}
                      onRename={
                        data && (crumb.id ? capabilities?.rename : renameSpace)
                          ? async (name) => {
                              if (crumb.id)
                                await actionClient.rename({ scope, entryId: crumb.id, name });
                              else await renameSpace!(name);
                              if (!optimistic.isCurrent()) return;
                              refresh();
                              setFeedback(undefined);
                              notify(labels.saved);
                            }
                          : undefined
                      }
                    />
                  ) : (
                    <>
                      <BreadcrumbLink
                        linkComponent={HostLink}
                        href={getFolderHref(crumb.id)}
                        className="min-w-0 wrap-anywhere text-muted-foreground"
                      >
                        {crumb.name}
                      </BreadcrumbLink>
                      <BreadcrumbSlash />
                    </>
                  )}
                </li>
              ))}
            </ol>
          </nav>
          {data?.space.href && (
            <IconTooltip label={`${labels.openRecord}: ${data.space.name}`}>
              <HostLink
                href={data.space.href}
                className={iconButtonClass}
                aria-label={`${labels.openRecord}: ${data.space.name}`}
              >
                <Link2Icon className="size-4 shrink-0" aria-hidden="true" />
              </HostLink>
            </IconTooltip>
          )}
        </div>
      )}
      <div className="flex min-w-0 flex-col gap-5 md:flex-row">
        <SubpageSidebar
          label={labels.navigation}
          closeLabel={labels.closeNavigation}
          pathname={trashView ? "" : getFolderHref(parentId)}
          linkComponent={HostLink}
          groups={[
            {
              id: "files",
              items: [],
              footer: (closeNavigation) => (
                <>
                  <div className="flex items-center gap-1">
                    <HostLink
                      href={getFolderHref(null)}
                      aria-current={!trashView && parentId === null ? "page" : undefined}
                      className={cn(
                        sidebarNavItemClass,
                        "min-w-0 flex-1",
                        !trashView && parentId === null && sidebarNavActiveClass,
                      )}
                      onClick={(event) => {
                        if (
                          !event.defaultPrevented &&
                          event.button === 0 &&
                          !event.metaKey &&
                          !event.ctrlKey &&
                          !event.shiftKey &&
                          !event.altKey
                        ) {
                          setTrashView(false);
                          if (parentId === null) refresh();
                          closeNavigation();
                        }
                      }}
                    >
                      <DriveFolderIcon
                        open={!trashView && parentId === null}
                        loading={foldersLoading}
                      />
                      <span className="min-w-0 flex-1 text-left wrap-anywhere">
                        {data?.space.name ?? labels.title}
                      </span>
                    </HostLink>
                    {data && renderFolderMenu(data.space)}
                  </div>
                  <DriveFolderTree
                    client={client}
                    scope={scope}
                    parentId={null}
                    currentFolderId={parentId}
                    breadcrumbs={data?.breadcrumbs ?? []}
                    labels={labels}
                    getFolderHref={getFolderHref}
                    linkComponent={HostLink}
                    refreshKey={revision}
                    onLoadingChange={setFoldersLoading}
                    filesActive={!trashView}
                    renderActions={renderFolderMenu}
                    onNavigate={() => {
                      setTrashView(false);
                      closeNavigation();
                    }}
                  />
                </>
              ),
            },
            ...(trashEnabled
              ? [
                  {
                    id: "trash",
                    items: [
                      {
                        id: "trash",
                        label: labels.trash,
                        icon: <Trash2Icon />,
                        active: trashView,
                        onSelect: () => setTrashView(true),
                      },
                    ],
                  },
                ]
              : []),
          ]}
        />
        <div className="min-w-0 flex-1 space-y-5">
          {recovery.trash}
          {trashView && trashEnabled ? null : removedFolder ? (
            <div className={tablePanelClass}>
              <p className="mb-3 text-sm">{labels.trashed}</p>
              <HostLink href={getFolderHref(removedFolder.parentId)} className={buttonClass}>
                {labels.openFolder}
              </HostLink>
            </div>
          ) : (
            <>
              {capabilities &&
                !capabilities.upload &&
                !capabilities.createFolder &&
                !capabilities.rename &&
                !capabilities.delete && (
                  <p className="text-right text-sm text-muted-foreground">{labels.readOnly}</p>
                )}
              <DriveFeedback {...feedback} />
              <div
                className={cn(tablePanelClass, "relative overflow-hidden")}
                aria-busy={loading}
                onDragEnter={(event) => {
                  if (!canDrop || !event.dataTransfer.types.includes("Files")) return;
                  event.preventDefault();
                  dragDepth.current += 1;
                  setDragActive(true);
                }}
                onDragLeave={() => {
                  dragDepth.current = Math.max(0, dragDepth.current - 1);
                  if (dragDepth.current === 0) setDragActive(false);
                }}
                onDragOver={(event) => {
                  if (canDrop && event.dataTransfer.types.includes("Files")) {
                    event.preventDefault();
                    event.dataTransfer.dropEffect = "copy";
                  }
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  dragDepth.current = 0;
                  setDragActive(false);
                  if (!canDrop || !data) return;
                  if (
                    Array.from(event.dataTransfer.items).some(
                      (item) => item.webkitGetAsEntry?.()?.isDirectory,
                    )
                  ) {
                    setFeedback({ message: labels.folderDrop, error: true });
                    return;
                  }
                  queue.add(Array.from(event.dataTransfer.files), data.maxFileBytes);
                }}
              >
                {canDrop && dragActive && (
                  <output
                    aria-atomic="true"
                    className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-primary bg-background/95 p-6 text-center text-foreground"
                  >
                    <UploadIcon className="size-10 shrink-0 text-primary" aria-hidden="true" />
                    <span className="text-lg font-semibold">{labels.dropActive}</span>
                    <span className="text-sm text-muted-foreground">
                      {labels.uploadLimit(data?.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES)}
                    </span>
                  </output>
                )}
                <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1.5">
                    <h2 className="text-base font-semibold wrap-anywhere">
                      {data?.breadcrumbs.at(-1)?.name ?? data?.space.name ?? labels.title}
                    </h2>
                    <p
                      className={cn(
                        "text-sm text-muted-foreground",
                        !capabilities?.upload && "invisible",
                      )}
                      aria-hidden={!capabilities?.upload}
                    >
                      {labels.drop}{" "}
                      {labels.uploadLimit(data?.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES)}
                    </p>
                  </div>
                  <div className="ml-auto flex items-center gap-2">
                    <TableSearch
                      value={search}
                      label={labels.searchFiles}
                      clearLabel={labels.clearSearch}
                      onValueChange={(value) => {
                        setSearch(value);
                        setCursors([]);
                      }}
                    />
                    <IconButton label={labels.refreshListing} disabled={loading} onClick={refresh}>
                      <RefreshCwIcon className="size-4" aria-hidden="true" />
                    </IconButton>
                  </div>
                </header>
                <div className="relative overflow-x-auto">
                  <DataTable
                    aria-label={data?.space.name ?? labels.title}
                    className={cn(tableClass, "min-w-[44rem]")}
                    data={
                      data
                        ? retainRemovedItems(
                            data.items,
                            folderData?.items ?? [],
                            optimistic.pending,
                          )
                        : []
                    }
                    getRowId={(entry) => entry.id}
                    columns={[
                      tableColumn(
                        "select",
                        capabilities?.delete && (
                          <th scope="col" className="w-10 p-2">
                            <TableSelectionCheckbox
                              label={labels.selectAllRows}
                              checked={selection.all}
                              mixed={selection.mixed}
                              onChange={selection.toggleAll}
                              disabled={actionsDisabled || !selectable.length}
                            />
                          </th>
                        ),
                      ),
                      tableColumn(
                        "name",
                        <TableSortHeader {...order} field="name" label={labels.name} />,
                      ),
                      tableColumn(
                        "updatedAt",
                        <TableSortHeader {...order} field="updatedAt" label={labels.modified} />,
                      ),
                      tableColumn(
                        "size",
                        <TableSortHeader {...order} field="size" label={labels.size} />,
                      ),
                      tableColumn(
                        "owner",
                        <th scope="col" className={tableHeaderClass}>
                          {labels.owner}
                        </th>,
                      ),
                      tableColumn(
                        "actions",
                        <th scope="col" className={tableActionHeaderClass}>
                          <div className="flex items-center justify-end gap-2">
                            <span className="sr-only">{labels.actions}</span>
                            {capabilities?.delete && (
                              <DriveBulkDelete
                                key={parentId ?? "root"}
                                client={client}
                                scope={scope}
                                selection={selection}
                                labels={labels}
                                disabled={actionsDisabled}
                                trashEnabled={trashEnabled}
                                onDeleted={deleted}
                              />
                            )}
                          </div>
                        </th>,
                      ),
                    ]}
                    caption={
                      loading &&
                      !!data?.items.length && (
                        <caption className="caption-bottom py-2 text-end">
                          <LoadingBadge label={labels.loading} />
                        </caption>
                      )
                    }
                    headerRowClassName={tableRowClass}
                    bodyClassName="[&_tr:last-child]:border-0"
                    beforeRows={
                      loading && !data?.items.length && !error ? (
                        <LoadingTableRows
                          columns={5 + (capabilities?.delete ? 1 : 0)}
                          label={labels.loading}
                        />
                      ) : (
                        (!!error || !data?.items.length) && (
                          <tr>
                            <td
                              colSpan={5 + (capabilities?.delete ? 1 : 0)}
                              className={cn(tableCellClass, "py-8")}
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <DriveFeedback
                                  message={
                                    error
                                      ? messageFor(error, labels)
                                      : search
                                        ? labels.noMatches
                                        : labels.empty
                                  }
                                  error={!!error}
                                />
                                {!!error && (
                                  <Button variant="secondary" onClick={refresh}>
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
                    {(entry) => (
                      <tr
                        hidden={
                          selection.isDeleting(entry.id) ||
                          !data?.items.some((row) => row.id === entry.id)
                        }
                        className={tableRowClass}
                      >
                        {capabilities?.delete && (
                          <td className="w-10 p-2">
                            <TableSelectionCheckbox
                              label={`${labels.selectRow}: ${entry.name}`}
                              checked={selection.isSelected(entry.id)}
                              onChange={(checked) => selection.toggle(entry.id, checked)}
                              disabled={actionsDisabled || entry.id.startsWith("pending-")}
                            />
                          </td>
                        )}
                        <td className={cn(tableCellClass, "max-w-[14rem] sm:max-w-none")}>
                          <div className="flex items-center gap-2">
                            {entry.kind === "folder" && entry.state === "ready" ? (
                              <HostLink
                                href={getFolderHref(entry.id)}
                                aria-disabled={entry.id.startsWith("pending-")}
                                onClick={(event) => {
                                  if (entry.id.startsWith("pending-")) event.preventDefault();
                                }}
                                className={cn(
                                  "inline-flex items-center gap-2 rounded break-all hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none aria-disabled:cursor-not-allowed",
                                  !entry.id.startsWith("pending-") && "group/drive-folder",
                                )}
                              >
                                <DriveFolderIcon className="size-5 text-muted-foreground" />
                                <span className="max-w-72 truncate" title={entry.name}>
                                  {entry.name}
                                </span>
                              </HostLink>
                            ) : (
                              <>
                                {entry.kind === "folder" ? (
                                  <FolderIcon
                                    className="size-5 shrink-0 text-muted-foreground"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <FileIcon
                                    className="size-5 shrink-0 text-muted-foreground"
                                    aria-hidden="true"
                                  />
                                )}
                                <span className="max-w-72 truncate" title={entry.name}>
                                  {entry.name}
                                </span>
                              </>
                            )}
                          </div>
                          {entry.state === "deleting" && (
                            <output className="mt-1 block text-xs text-muted-foreground">
                              {labels.deleting}
                            </output>
                          )}
                        </td>
                        <td
                          className={cn(tableCellClass, "whitespace-nowrap text-muted-foreground")}
                        >
                          <DriveModified
                            value={entry.updatedAt}
                            locale={locale}
                            fallback={labels.unavailable}
                          />
                        </td>
                        <td
                          className={cn(tableCellClass, "whitespace-nowrap text-muted-foreground")}
                        >
                          <DriveSize
                            value={entry.kind === "file" ? entry.size : undefined}
                            locale={locale}
                            fallback={labels.unavailable}
                          />
                        </td>
                        <td className={cn(tableCellClass, "text-muted-foreground")}>
                          <DriveOwner owner={data?.space.owner} fallback={labels.unavailable} />
                        </td>
                        <td className={tableActionCellClass}>
                          <div className={tableActionsClass}>
                            {onSelectFile &&
                              entry.kind === "file" &&
                              entry.state === "ready" &&
                              (!isSelectableFile || isSelectableFile(entry)) && (
                                <Button
                                  disabled={actionsDisabled}
                                  onClick={() => onSelectFile(entry)}
                                >
                                  {selectFileLabel}
                                </Button>
                              )}
                            {entry.state === "ready" &&
                              capabilities?.download &&
                              entry.kind === "file" && (
                                <IconButton
                                  label={labels.download}
                                  disabled={actionsDisabled || downloading}
                                  onClick={() => void download(entry)}
                                >
                                  <DownloadIcon aria-hidden="true" />
                                </IconButton>
                              )}
                            {entry.state === "ready" && capabilities?.rename && (
                              <EntryDialog
                                client={actionClient}
                                scope={scope}
                                parentId={parentId}
                                entry={entry}
                                disabled={actionsDisabled}
                                labels={labels}
                                refresh={() => {
                                  refresh();
                                  setFeedback(undefined);
                                  notify(labels.saved);
                                }}
                              >
                                <PencilIcon className="size-4 shrink-0" aria-hidden="true" />
                              </EntryDialog>
                            )}
                            {capabilities?.delete && (
                              <EntryDialog
                                client={actionClient}
                                scope={scope}
                                parentId={parentId}
                                entry={entry}
                                deleting
                                trashing={trashEnabled && entry.state === "ready"}
                                disabled={actionsDisabled}
                                labels={labels}
                                refresh={() => deleted(entry)}
                              >
                                <Trash2Icon className="size-4 shrink-0" aria-hidden="true" />
                              </EntryDialog>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </DataTable>
                </div>
                <TablePagination
                  label={labels.title}
                  page={cursors.length + 1}
                  previousLabel={labels.previous}
                  nextLabel={labels.next}
                  previousDisabled={cursors.length === 0}
                  nextDisabled={!!error || !data?.nextCursor}
                  disabled={actionsDisabled}
                  onPrevious={() => setCursors(cursors.slice(0, -1))}
                  onNext={() => {
                    if (data?.nextCursor) setCursors([...cursors, data.nextCursor]);
                  }}
                />
              </div>
            </>
          )}
        </div>
      </div>
      <DriveToasts labels={labels} queue={queue} />
    </section>
  );
}
