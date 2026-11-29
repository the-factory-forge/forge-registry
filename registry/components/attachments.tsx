"use client";

import { Dialog } from "@base-ui/react/dialog";
import { ChevronRight, Folder, ImageIcon, Trash2Icon, UploadIcon, XIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { Button, IconButton } from "@/components/buttons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/dropdown-menu";

export interface AttachmentEntry {
  id: string;
  name: string;
}
export interface AttachmentLibrary {
  rootLabel?: string;
  initialPath: readonly AttachmentEntry[];
  list(input: {
    path: readonly AttachmentEntry[];
    search: string;
    cursor?: string;
    signal: AbortSignal;
  }): Promise<{
    items: (AttachmentEntry & { folder?: boolean })[];
    nextCursor?: string;
  }>;
}

export const attachmentLabels = {
  library: "Choose from library",
  uploadNew: "Upload new",
  root: "Library",
  search: "Search",
  empty: "No images found.",
  loading: "Loading…",
  failure: "Could not load images.",
  retry: "Retry",
  previous: "Previous",
  next: "Next",
  close: "Close",
  remove: "Remove image",
  photo: "Photo",
  noImage: "No image",
  uploading: "Uploading…",
  uploaded: "Uploaded",
  failed: "Could not attach image.",
};
export type AttachmentLabels = typeof attachmentLabels;
export type AttachmentStatus = "idle" | "uploading" | "error" | "done";

// Image composition from shadcn/ui Base Attachment, sized for a cover field.
export function Attachment({
  name,
  description,
  state,
  media,
  removeAction,
  actions,
}: {
  name: string;
  description?: string;
  state: AttachmentStatus;
  media?: ReactNode;
  removeAction?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div
      data-slot="attachment"
      data-state={state}
      data-orientation="vertical"
      className="group/attachment relative flex w-full min-w-0 flex-col gap-2 rounded-xl border border-border bg-card p-2 text-card-foreground focus-within:ring-1 focus-within:ring-ring/50 data-[state=error]:border-destructive/50 data-[state=idle]:border-dashed"
    >
      {(media || actions || removeAction) && (
        <div className="relative">
          <div
            data-slot="attachment-media"
            data-variant="image"
            className="flex aspect-video max-h-48 w-full items-center justify-center overflow-hidden rounded-lg bg-muted text-muted-foreground"
          >
            {media ?? <ImageIcon aria-hidden="true" />}
          </div>
          {removeAction && (
            <div className="absolute top-2 right-2 rounded-md bg-card">{removeAction}</div>
          )}
          {actions && (
            <div data-slot="attachment-actions" className="absolute right-2 bottom-2 flex gap-1">
              {actions}
            </div>
          )}
        </div>
      )}
      <div data-slot="attachment-content" className="min-w-0 px-1 text-sm leading-tight">
        <span
          data-slot="attachment-title"
          className="block truncate font-medium group-data-[state=uploading]/attachment:motion-safe:animate-pulse"
        >
          {name}
        </span>
        <output
          data-slot="attachment-description"
          className="block text-xs text-muted-foreground group-data-[state=error]/attachment:text-destructive"
        >
          {description}
        </output>
      </div>
    </div>
  );
}

export interface AttachmentsProps {
  label: string;
  name?: string;
  media?: ReactNode;
  description?: string;
  state?: AttachmentStatus;
  labels?: Partial<AttachmentLabels>;
  library: AttachmentLibrary;
  onPick: (item: AttachmentEntry) => void;
  onFile?: (file: File) => void;
  onRemove?: () => void;
  onRetry?: () => void;
  readOnly?: boolean;
  disabled?: boolean;
  inputLabel?: string;
}

export function Attachments({
  label,
  name,
  media,
  description,
  state = name ? "done" : "idle",
  labels: overrides,
  library,
  onPick,
  onFile,
  onRemove,
  onRetry,
  readOnly,
  disabled,
  inputLabel,
}: AttachmentsProps) {
  const labels = { ...attachmentLabels, ...overrides };
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const legend = useRef<HTMLLegendElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend ref={legend} tabIndex={-1} className="text-sm font-medium">
        {label}
      </legend>
      <Attachment
        name={name || labels.noImage}
        media={media}
        state={state}
        description={description}
        removeAction={
          !readOnly &&
          onRemove && (
            <IconButton
              variant="destructive"
              label={labels.remove + " — " + label}
              disabled={disabled}
              onClick={onRemove}
            >
              <Trash2Icon className="size-4 shrink-0" aria-hidden="true" />
            </IconButton>
          )
        }
        actions={
          !readOnly && (
            <DropdownMenu>
              <DropdownMenuTrigger
                ref={trigger}
                render={<Button />}
                disabled={disabled}
                aria-label={labels.photo + " — " + label}
              >
                <UploadIcon aria-hidden="true" />
                {labels.photo}
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-max">
                <DropdownMenuItem onClick={() => setOpen(true)}>{labels.library}</DropdownMenuItem>
                {onFile && (
                  <DropdownMenuItem onClick={() => input.current?.click()}>
                    {labels.uploadNew}
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )
        }
      />
      {onRetry && !readOnly && (
        <Button disabled={disabled} onClick={onRetry}>
          {labels.retry}
        </Button>
      )}
      {onFile && !readOnly && (
        <input
          ref={input}
          className="hidden"
          type="file"
          disabled={disabled}
          accept="image/jpeg,image/png,image/webp"
          aria-label={inputLabel ?? labels.uploadNew}
          onChange={(e) => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = "";
            if (file) onFile(file);
          }}
        />
      )}
      <Dialog.Root open={open && !readOnly && !disabled} onOpenChange={setOpen}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-foreground/40" />
          <Dialog.Popup
            finalFocus={() =>
              trigger.current?.matches(":disabled") ? legend.current : trigger.current
            }
            className="fixed top-1/2 left-1/2 z-50 max-h-[85dvh] w-[min(32rem,calc(100%-2rem))] -translate-1/2 space-y-4 overflow-y-auto rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-lg"
          >
            <header className="flex items-center justify-between gap-2">
              <Dialog.Title className="text-lg font-semibold">{labels.library}</Dialog.Title>
              <Dialog.Close render={<Button size="icon" aria-label={labels.close} />}>
                <XIcon />
              </Dialog.Close>
            </header>
            {open && (
              <LibraryContents
                library={library}
                labels={labels}
                onChoose={(item) => {
                  setOpen(false);
                  onPick(item);
                }}
              />
            )}
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </fieldset>
  );
}

function LibraryContents({
  library,
  labels,
  onChoose,
}: {
  library: AttachmentLibrary;
  labels: AttachmentLabels;
  onChoose: (entry: AttachmentEntry) => void;
}) {
  const [path, setPath] = useState(library.initialPath);
  const [search, setSearch] = useState("");
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined]);
  const [retry, setRetry] = useState(0);
  const cursor = cursors.at(-1);
  const query = useMemo(
    () => ({ library, path, search, cursor, retry }),
    [library, path, search, cursor, retry],
  );
  const [result, setResult] = useState<{
    query: typeof query;
    page?: Awaited<ReturnType<AttachmentLibrary["list"]>>;
  }>();
  const page = result?.query === query ? result.page : undefined;
  const failed = result?.query === query && !result.page;
  useEffect(() => {
    const controller = new AbortController();
    async function loadPage() {
      let cursor = query.cursor;
      const seen = new Set<string>();
      while (!controller.signal.aborted) {
        const page = await query.library.list({
          path: query.path,
          search: query.search,
          cursor,
          signal: controller.signal,
        });
        if (page.items.length || !page.nextCursor) {
          if (!controller.signal.aborted) setResult({ query, page });
          return;
        }
        // A Drive page can contain only inaccessible spaces or unsupported files.
        if (seen.has(page.nextCursor)) throw new Error("Repeated library cursor");
        seen.add(page.nextCursor);
        cursor = page.nextCursor;
      }
    }
    void loadPage().catch(() => {
      if (!controller.signal.aborted) setResult({ query });
    });
    return () => controller.abort();
  }, [query]);
  function navigate(next: readonly AttachmentEntry[]) {
    setPath(next);
    setSearch("");
    setCursors([undefined]);
  }
  return (
    <>
      <nav aria-label={labels.library} className="flex flex-wrap items-center gap-1 text-sm">
        {[{ id: "", name: library.rootLabel ?? labels.root }, ...path].map((folder, index) => (
          <span key={folder.id} className="inline-flex items-center gap-1">
            {index > 0 && <ChevronRight aria-hidden="true" className="size-3" />}
            {index === path.length ? (
              <span aria-current="page">{folder.name}</span>
            ) : (
              <Button variant="link" onClick={() => navigate(path.slice(0, index))}>
                {folder.name}
              </Button>
            )}
          </span>
        ))}
      </nav>
      <input
        type="search"
        value={search}
        maxLength={250}
        placeholder={labels.search}
        aria-label={labels.search}
        className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
        onChange={(e) => {
          setSearch(e.target.value);
          setCursors([undefined]);
        }}
      />
      <div className="min-h-20 space-y-1">
        {failed ? (
          <div role="alert">
            {labels.failure} <Button onClick={() => setRetry((v) => v + 1)}>{labels.retry}</Button>
          </div>
        ) : !page ? (
          <output>{labels.loading}</output>
        ) : page.items.length === 0 ? (
          <output>{labels.empty}</output>
        ) : (
          page.items.map((item) => (
            <Button
              key={item.id}
              variant="secondary"
              className="w-full justify-start text-left"
              onClick={() => (item.folder ? navigate([...path, item]) : onChoose(item))}
            >
              {item.folder ? <Folder aria-hidden="true" /> : <ImageIcon aria-hidden="true" />}
              <span className="truncate">{item.name}</span>
            </Button>
          ))
        )}
      </div>
      {(cursors.length > 1 || page?.nextCursor) && (
        <div className="flex gap-2">
          <Button disabled={cursors.length === 1} onClick={() => setCursors((c) => c.slice(0, -1))}>
            {labels.previous}
          </Button>
          <Button
            disabled={!page?.nextCursor}
            onClick={() => setCursors((c) => [...c, page?.nextCursor])}
          >
            {labels.next}
          </Button>
        </div>
      )}
    </>
  );
}
