"use client";

import { ChevronLeftIcon, FileIcon, FolderIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/buttons";
import { LoadingBadge, LoadingSkeleton } from "@/components/loading-indicator";
import { driveLabels, type DriveLabels } from "@/components/plugins/drive/labels";
import type { DriveClient, DriveEntry, DriveScope } from "@/components/plugins/drive/types";
import { useDriveListing } from "@/components/plugins/drive/use-listing";
import { ErrorBadge } from "@/components/status";
import { TablePagination } from "@/components/table-pagination";
import { TableSearch } from "@/components/table-search";

type Folder = { scope: DriveScope; parentId: string | null; name: string };
type Item =
  | { name: string; folder: Folder }
  | { name: string; file: DriveEntry; downloadable: boolean };

export function AgentDrivePicker({
  client,
  onPick,
  labels: overrides,
  maxFileBytes = 25 * 1024 * 1024,
}: {
  client: Pick<DriveClient, "listSpaces" | "listEntries" | "getDownload">;
  onPick: (file: File) => void;
  labels?: Partial<DriveLabels>;
  maxFileBytes?: number;
}) {
  const labels = { ...driveLabels, ...overrides };
  const [path, setPath] = useState<Folder[]>([]);
  const [search, setSearch] = useState("");
  const [cursors, setCursors] = useState<string[]>([]);
  const [revision, setRevision] = useState(0);
  const [reading, setReading] = useState(false);
  const [readError, setReadError] = useState(false);
  const download = useRef<AbortController | null>(null);
  const folder = path.at(-1);
  const cursor = cursors.at(-1);
  const queryKey = JSON.stringify([folder, cursor, search]);
  const load = useCallback(
    async (
      signal: AbortSignal,
    ): Promise<{ client: typeof client; queryKey: string; items: Item[]; nextCursor?: string }> => {
      const query = { search, cursor, signal };
      if (!folder) {
        const { items, nextCursor } = await client.listSpaces(query);
        return {
          client,
          queryKey,
          items: items.map(({ scope, name }) => ({
            name,
            folder: { scope, parentId: null, name },
          })),
          nextCursor,
        };
      }
      const result = await client.listEntries({
        ...query,
        scope: folder.scope,
        parentId: folder.parentId,
      });
      return {
        client,
        queryKey,
        items: result.items
          .filter((entry) => entry.state === "ready")
          .map((entry) =>
            entry.kind === "folder"
              ? {
                  name: entry.name,
                  folder: { scope: folder.scope, parentId: entry.id, name: entry.name },
                }
              : { name: entry.name, file: entry, downloadable: result.space.capabilities.download },
          ),
        nextCursor: result.nextCursor,
      };
    },
    [client, cursor, folder, search, queryKey],
  );
  const { data: result, loading, error } = useDriveListing(load, revision);
  const data = result?.client === client && result.queryKey === queryKey ? result : undefined;
  useEffect(() => () => download.current?.abort(), [client]);

  function navigate(next: Folder[]) {
    setPath(next);
    setSearch("");
    setCursors([]);
    setReadError(false);
  }
  async function select(entry: DriveEntry) {
    if (!folder || download.current) return;
    const controller = new AbortController();
    download.current = controller;
    setReading(true);
    setReadError(false);
    try {
      const { url } = await client.getDownload({ scope: folder.scope, entryId: entry.id });
      const response = await fetch(url, { signal: controller.signal, credentials: "omit" });
      if (!response.ok) throw new Error();
      const bytes = await response.blob();
      controller.signal.throwIfAborted();
      if (bytes.size > maxFileBytes) throw new Error();
      onPick(new File([bytes], entry.name, { type: entry.contentType }));
    } catch {
      if (!controller.signal.aborted) setReadError(true);
    } finally {
      download.current = null;
      setReading(false);
    }
  }

  return (
    <div className="space-y-3">
      {folder && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Button disabled={reading} onClick={() => navigate(path.slice(0, -1))}>
            <ChevronLeftIcon aria-hidden="true" />
            {path.at(-2)?.name ?? labels.spaces}
          </Button>
          <span className="min-w-0 font-medium break-words">{folder.name}</span>
        </div>
      )}
      <TableSearch
        alwaysExpanded
        className="w-full"
        value={search}
        label={folder ? labels.searchFiles : labels.searchSpaces}
        clearLabel={labels.clearSearch}
        onValueChange={(value) => {
          setSearch(value);
          setCursors([]);
          setReadError(false);
        }}
      />
      <div aria-busy={loading || reading} className="min-h-20">
        {loading && !data ? (
          <div className="space-y-3">
            <LoadingBadge label={labels.loading} />
            <LoadingSkeleton className="h-9 w-full" />
            <LoadingSkeleton className="h-9 w-full" />
          </div>
        ) : error ? (
          <div className="flex flex-wrap items-center gap-2">
            <ErrorBadge>{labels.error}</ErrorBadge>
            <Button onClick={() => setRevision((value) => value + 1)}>{labels.retry}</Button>
          </div>
        ) : !data?.items.length ? (
          <output className="text-sm text-muted-foreground">
            {!folder ? labels.emptySpaces : search ? labels.noMatches : labels.empty}
          </output>
        ) : (
          <ul className="space-y-1">
            {data.items.map((item) => {
              const Icon = "folder" in item ? FolderIcon : FileIcon;
              return (
                <li key={"folder" in item ? JSON.stringify(item.folder) : item.file.id}>
                  <Button
                    variant="secondary"
                    className="w-full justify-start text-left hover:bg-accent"
                    disabled={
                      loading ||
                      reading ||
                      ("file" in item && (!item.downloadable || item.file.size > maxFileBytes))
                    }
                    onClick={() =>
                      "folder" in item ? navigate([...path, item.folder]) : void select(item.file)
                    }
                  >
                    <Icon aria-hidden="true" className="shrink-0" />
                    <span className="break-all">{item.name}</span>
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {reading && <LoadingBadge label={labels.loading} />}
      {readError && <ErrorBadge>{labels.error}</ErrorBadge>}
      {(cursor || data?.nextCursor) && (
        <TablePagination
          page={cursors.length + 1}
          disabled={loading || reading}
          label={folder?.name ?? labels.spaces}
          previousLabel={labels.previous}
          nextLabel={labels.next}
          previousDisabled={!cursor}
          nextDisabled={!data?.nextCursor}
          onPrevious={() => setCursors(cursors.slice(0, -1))}
          onNext={() => {
            if (data?.nextCursor) setCursors([...cursors, data.nextCursor]);
          }}
        />
      )}
    </div>
  );
}
