"use client";

import {
  DownloadIcon,
  FileIcon,
  FolderIcon,
  LayoutGridIcon,
  ListIcon,
  MicIcon,
  Trash2Icon,
} from "lucide-react";
import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";

import { ActionToastProvider, useActionToast } from "@/components/action-toast";
import { AttachmentAction } from "@/components/attachment-action";
import {
  AttachmentLibraryPicker,
  AttachmentMetadata,
  Lightbox,
  type AttachmentEntry,
  type AttachmentLibrary,
} from "@/components/attachments";
import { Button, IconButton } from "@/components/buttons";
import { Link } from "@/components/link";
import { driveLabels } from "@/components/plugins/drive/labels";
import type {
  DriveBrowserProps,
  DriveClient,
  DriveEntry,
  DriveScope,
} from "@/components/plugins/drive/types";
import { DriveToasts, EntryDialog, messageFor } from "@/components/plugins/drive/ui";
import { useDriveListing } from "@/components/plugins/drive/use-listing";
import { useUploads } from "@/components/plugins/drive/use-uploads";
import { DriveError, safeDownloadUrl } from "@/components/plugins/drive/utils";
import type { Project } from "@/components/plugins/projects/types";
import { LoadingBadge, ErrorBadge } from "@/components/status";
import { TablePagination } from "@/components/table-pagination";
import { cn } from "@/components/utils/cn";
import { useActionLifetime } from "@/components/utils/use-optimistic-action";

import { AudioNote, audioNoteLabels } from "./audio-note";
import { projectDriveScope } from "./scope";

const documentLabels = {
  ...driveLabels,
  ...audioNoteLabels,
  title: "Project documents",
  attachments: "Attachments",
  library: "Attachment library",
  list: "List view",
  gallery: "Gallery view",
  enlarge: "Enlarge",
  imageError: "Could not load the preview.",
  empty: "No documents yet.",
  manage: "Manage files",
};

export interface ProjectDocumentsProps extends Pick<
  DriveBrowserProps,
  | "client"
  | "parentId"
  | "getFolderHref"
  | "linkComponent"
  | "transferUpload"
  | "refreshVersion"
  | "locale"
  | "className"
> {
  project: Pick<Project, "id">;
  labels?: Partial<typeof documentLabels>;
  manageHref?: string;
  /** Optional installed capabilities for a ready, authorized file (for example audio transcription). */
  renderFileContent?: (entry: DriveEntry, scope: DriveScope) => ReactNode;
  listView?: boolean;
  onListViewChange: (list: boolean) => void;
  cursors?: readonly string[];
  onCursorsChange: (cursors: string[]) => void;
}

const previewable = (entry: DriveEntry) =>
  entry.kind === "file" &&
  entry.state === "ready" &&
  ["image/jpeg", "image/png", "image/webp"].includes(entry.contentType);

async function documentUrl(client: DriveClient, scope: DriveScope, id: string, preview = false) {
  const { url } = await client.getDownload({ scope, entryId: id, preview });
  const safe = safeDownloadUrl(url);
  if (!safe) throw new DriveError("INVALID");
  return safe;
}

function DocumentPhoto({
  client,
  scope,
  entry,
  labels,
}: {
  client: DriveClient;
  scope: DriveScope;
  entry: DriveEntry;
  labels: typeof documentLabels;
}) {
  const [retry, setRetry] = useState(0);
  const [broken, setBroken] = useState(false);
  const load = useCallback(
    () => documentUrl(client, scope, entry.id, true),
    [client, scope, entry.id],
  );
  const { data: url, loading, error } = useDriveListing(load, retry);
  if (loading) return <LoadingBadge label={labels.loading} />;
  if (broken || error || !url)
    return (
      <div className="space-y-2 text-center">
        <p className="text-sm">{labels.imageError}</p>
        <Button
          onClick={() => {
            setBroken(false);
            setRetry((n) => n + 1);
          }}
        >
          {labels.retry}
        </Button>
      </div>
    );
  return (
    <Lightbox
      src={url}
      alt={entry.name}
      enlargeLabel={labels.enlarge}
      closeLabel={labels.close}
      imageErrorLabel={labels.imageError}
      className="h-full rounded-lg"
    >
      <img
        src={url}
        alt={entry.name}
        loading="lazy"
        decoding="async"
        onError={() => setBroken(true)}
        className="size-full object-contain"
      />
    </Lightbox>
  );
}

export function ProjectDocuments(props: ProjectDocumentsProps) {
  const [owner, setOwner] = useState({ client: props.client, generation: 0 });
  if (owner.client !== props.client)
    setOwner({ client: props.client, generation: owner.generation + 1 });
  // Pending uploads, microphone requests and signed previews belong to this authorized folder.
  return (
    <ActionToastProvider closeLabel={props.labels?.close}>
      <DocumentFolder
        key={JSON.stringify([props.project.id, props.parentId, owner.generation])}
        {...props}
      />
    </ActionToastProvider>
  );
}

function DocumentFolder({
  client,
  project,
  parentId = null,
  getFolderHref,
  linkComponent: HostLink = Link,
  transferUpload,
  refreshVersion = 0,
  locale,
  className,
  manageHref,
  renderFileContent,
  labels: overrides,
  listView = false,
  onListViewChange,
  cursors = [],
  onCursorsChange,
}: ProjectDocumentsProps) {
  const labels = useMemo(() => ({ ...documentLabels, ...overrides }), [overrides]);
  const scope = useMemo(() => projectDriveScope({ id: project.id }), [project.id]);
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision((value) => value + 1);
  const cursor = cursors.at(-1);
  const load = useCallback(
    (signal: AbortSignal) => client.listEntries({ scope, parentId, cursor, signal }),
    [client, scope, parentId, cursor],
  );
  const { data, loading, error } = useDriveListing(load, refreshVersion + revision);
  const capabilities = data?.space.capabilities;
  const queue = useUploads(client, scope, parentId, refresh, transferUpload);
  const input = useRef<HTMLInputElement>(null);
  const destination = useRef(parentId);
  const lifetime = useActionLifetime();
  const notify = useActionToast();
  const [downloadError, setDownloadError] = useState("");
  const library = useMemo<AttachmentLibrary>(
    () => ({
      initialPath: data?.breadcrumbs ?? [],
      async list({ path, search, cursor, signal }) {
        const page = await client.listEntries({
          scope,
          parentId: path.at(-1)?.id ?? null,
          search,
          cursor,
          signal,
        });
        if (!page.space.capabilities.download) throw new DriveError("FORBIDDEN");
        return {
          nextCursor: page.nextCursor,
          items: page.items
            .filter((entry) => entry.state === "ready")
            .map((entry) => ({
              id: entry.id,
              name: entry.name,
              folder: entry.kind === "folder",
              size: entry.kind === "file" ? entry.size : undefined,
              contentType: entry.contentType,
              uploadedAt: entry.uploadedAt ?? entry.updatedAt,
              preview: previewable(entry)
                ? () => documentUrl(client, scope, entry.id, true)
                : undefined,
            })),
        };
      },
    }),
    [client, scope, data?.breadcrumbs],
  );

  async function download(entry: AttachmentEntry) {
    if (!capabilities?.download) return;
    setDownloadError("");
    try {
      const url = await documentUrl(client, scope, entry.id);
      if (!lifetime.isCurrent()) return;
      const link = document.createElement("a");
      link.href = url;
      link.download = entry.name;
      link.rel = "noopener";
      link.click();
    } catch (failure) {
      if (lifetime.isCurrent()) setDownloadError(messageFor(failure, labels));
    }
  }
  function chooseFiles(path: readonly AttachmentEntry[]) {
    if (!capabilities?.upload) return;
    destination.current = path.at(-1)?.id ?? null;
    input.current?.click();
  }
  const tile = (
    <AttachmentAction
      kind="file"
      label={labels.attachments}
      description={data && capabilities?.upload ? labels.uploadLimit(data.maxFileBytes) : undefined}
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes("Files")) event.preventDefault();
      }}
      onDrop={(event) => {
        event.preventDefault();
        if (data && capabilities?.upload)
          queue.add(Array.from(event.dataTransfer.files), data.maxFileBytes);
      }}
    />
  );
  return (
    <section className={cn("@container/documents space-y-5", className)} aria-label={labels.title}>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{labels.title}</h2>
        {manageHref && data && (
          <HostLink
            href={manageHref}
            className="text-sm text-muted-foreground underline underline-offset-4"
          >
            {labels.manage}
          </HostLink>
        )}
      </header>
      {parentId && data && (
        <nav aria-label={labels.breadcrumbs} className="flex flex-wrap items-center gap-2 text-sm">
          <HostLink className="underline" href={getFolderHref(null)}>
            {labels.attachments}
          </HostLink>
          {data.breadcrumbs.map((crumb) => (
            <HostLink
              key={crumb.id}
              className="underline"
              aria-current={crumb.id === parentId ? "page" : undefined}
              href={getFolderHref(crumb.id)}
            >
              {crumb.name}
            </HostLink>
          ))}
        </nav>
      )}
      {data && (capabilities?.upload || capabilities?.download) && (
        <div className="grid items-start gap-5 @3xl/documents:grid-cols-2">
          {capabilities.upload && (
            <input
              ref={input}
              type="file"
              multiple
              hidden
              aria-label={labels.upload}
              onChange={(event) => {
                queue.add(
                  Array.from(event.currentTarget.files ?? []),
                  data.maxFileBytes,
                  destination.current,
                );
                event.currentTarget.value = "";
              }}
            />
          )}
          {capabilities.download ? (
            <AttachmentLibraryPicker
              trigger={tile}
              locale={locale}
              library={library}
              labels={{
                library: labels.library,
                root: labels.attachments,
                uploadNew: labels.upload,
                search: labels.searchFiles,
                gallery: labels.gallery,
                list: labels.list,
                empty: labels.empty,
                loading: labels.loading,
                retry: labels.retry,
                failure: labels.error,
                previous: labels.previous,
                next: labels.next,
                close: labels.close,
              }}
              onUpload={capabilities.upload ? chooseFiles : undefined}
              onPick={(entry) => void download(entry)}
            />
          ) : (
            <AttachmentAction
              kind="file"
              label={labels.attachments}
              description={labels.uploadLimit(data.maxFileBytes)}
              onClick={() => chooseFiles(data.breadcrumbs)}
            />
          )}
          {capabilities.upload && (
            <AudioNote labels={labels} onSave={(file) => queue.add([file], data.maxFileBytes)} />
          )}
        </div>
      )}
      {loading && <LoadingBadge label={labels.loading} />}
      {!!error && (
        <div className="flex items-center gap-2">
          <ErrorBadge>{messageFor(error, labels)}</ErrorBadge>
          <Button onClick={refresh}>{labels.retry}</Button>
        </div>
      )}
      {downloadError && <ErrorBadge>{downloadError}</ErrorBadge>}
      {data && !loading && !error && !data.items.length && (
        <p className="py-6 text-sm text-muted-foreground">{labels.empty}</p>
      )}
      {!!data?.items.length && (
        <>
          <div className="flex justify-end">
            <IconButton
              label={listView ? labels.gallery : labels.list}
              variant="outline"
              onClick={() => onListViewChange(!listView)}
            >
              {listView ? <LayoutGridIcon /> : <ListIcon />}
            </IconButton>
          </div>
          <ul
            aria-label={labels.attachments}
            className={
              listView
                ? "grid gap-2"
                : "grid items-start gap-4 @lg/documents:grid-cols-2 @4xl/documents:grid-cols-3"
            }
          >
            {data.items.map((entry) => {
              const folder = entry.kind === "folder";
              const photo = !listView && capabilities?.download && previewable(entry);
              const fileContent =
                !folder && capabilities?.download && entry.state === "ready"
                  ? renderFileContent?.(entry, scope)
                  : null;
              const Icon = folder
                ? FolderIcon
                : entry.contentType.startsWith("audio/")
                  ? MicIcon
                  : FileIcon;
              const downloadButton = !folder &&
                capabilities?.download &&
                entry.state === "ready" && (
                  <Button
                    variant="outline"
                    aria-label={`${labels.download} ${entry.name}`}
                    onClick={() => void download(entry)}
                  >
                    <DownloadIcon aria-hidden="true" />
                    {labels.download}
                  </Button>
                );
              return (
                <li
                  key={entry.id}
                  className={cn(
                    "min-w-0 rounded-xl border border-border bg-card p-2 text-card-foreground",
                    listView && "flex flex-wrap items-center gap-2",
                  )}
                >
                  <div className="flex min-w-0 flex-1 items-start gap-2 p-1">
                    {!photo && (
                      <Icon
                        aria-hidden="true"
                        className="mt-0.5 size-5 shrink-0 text-muted-foreground"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-medium wrap-anywhere">
                        {folder && entry.state === "ready" ? (
                          <HostLink
                            href={getFolderHref(entry.id)}
                            className="underline underline-offset-4"
                          >
                            {entry.name}
                          </HostLink>
                        ) : (
                          entry.name
                        )}
                      </h3>
                      <AttachmentMetadata
                        locale={locale}
                        size={folder ? undefined : entry.size}
                        uploadedAt={entry.uploadedAt ?? entry.updatedAt}
                      />
                    </div>
                    {capabilities?.delete && (
                      <EntryDialog
                        client={client}
                        scope={scope}
                        parentId={parentId}
                        entry={entry}
                        labels={labels}
                        deleting
                        trashing={!!client.trashEntry && entry.state === "ready"}
                        refresh={() => {
                          refresh();
                          notify(
                            client.trashEntry && entry.state === "ready"
                              ? labels.trashed
                              : labels.deleted,
                          );
                        }}
                      >
                        <Trash2Icon aria-hidden="true" />
                      </EntryDialog>
                    )}
                  </div>
                  {photo ? (
                    <div className="relative mt-2 flex aspect-video max-h-48 w-full items-center justify-center overflow-hidden rounded-lg bg-muted">
                      <DocumentPhoto
                        key={entry.updatedAt}
                        client={client}
                        scope={scope}
                        entry={entry}
                        labels={labels}
                      />
                      <div className="absolute right-2 bottom-2">{downloadButton}</div>
                    </div>
                  ) : (
                    downloadButton && (
                      <div
                        className={cn(
                          "flex min-w-0 flex-wrap items-start gap-x-2",
                          (!listView || renderFileContent) && "w-full",
                          !listView && "mt-2",
                        )}
                      >
                        {downloadButton}
                        {fileContent}
                      </div>
                    )
                  )}
                  {photo && fileContent}
                </li>
              );
            })}
          </ul>
        </>
      )}
      {data && (
        <TablePagination
          label={labels.title}
          page={cursors.length + 1}
          nextDisabled={!data.nextCursor}
          previousDisabled={!cursors.length}
          disabled={loading}
          onPrevious={() => onCursorsChange(cursors.slice(0, -1))}
          onNext={() => {
            if (data.nextCursor) onCursorsChange([...cursors, data.nextCursor]);
          }}
          previousLabel={labels.previous}
          nextLabel={labels.next}
        />
      )}
      <DriveToasts labels={labels} queue={queue} />
    </section>
  );
}
