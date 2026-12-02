"use client";

import { Dialog } from "@base-ui/react/dialog";
import {
  ChevronRight,
  Folder,
  ImageIcon,
  LayoutGridIcon,
  Trash2Icon,
  UploadIcon,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { Button, IconButton } from "@/components/buttons";
import { DialogCloseButton } from "@/components/dialog-close-button";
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
export interface AttachmentLibraryItem extends AttachmentEntry {
  folder?: boolean;
  contentType?: string;
  size?: number;
  preview?: string | (() => Promise<string>);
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
    items: AttachmentLibraryItem[];
    nextCursor?: string;
  }>;
}

export const attachmentLabels = {
  library: "Choose from library",
  uploadNew: "Upload new",
  root: "Library",
  search: "Search",
  gallery: "Gallery view",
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
  caption,
  description,
  state,
  media,
  removeAction,
  actions,
}: {
  name: string;
  caption?: ReactNode;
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
          {caption ?? name}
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
  caption?: ReactNode;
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
  caption,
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
        caption={caption}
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
                className="focus-visible:border-muted-foreground enabled:hover:border-muted-foreground"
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
            className="fixed top-1/2 left-1/2 z-50 max-h-[85dvh] w-[min(32rem,calc(100%-2rem))] -translate-1/2 scroll-pt-48 space-y-4 overflow-y-auto rounded-2xl border border-border bg-card px-5 pb-5 text-card-foreground shadow-lg"
          >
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
  const [gallery, setGallery] = useState(false);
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
      <header className="sticky top-0 z-10 -mx-5 space-y-4 bg-card px-5 pt-5 pb-2 backdrop-blur-sm supports-backdrop-filter:bg-card/80">
        <div className="flex items-center justify-between gap-2">
          <Dialog.Title className="text-lg font-semibold">{labels.library}</Dialog.Title>
          <DialogCloseButton label={labels.close} />
        </div>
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
        <div className="flex items-center gap-2">
          <input
            type="search"
            value={search}
            maxLength={250}
            placeholder={labels.search}
            aria-label={labels.search}
            className="w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm"
            onChange={(e) => {
              setSearch(e.target.value);
              setCursors([undefined]);
            }}
          />
          <IconButton
            label={labels.gallery}
            aria-pressed={gallery}
            variant={gallery ? "primary" : "outline"}
            className="size-10 md:size-10"
            onClick={() => setGallery((current) => !current)}
          >
            <LayoutGridIcon aria-hidden="true" />
          </IconButton>
        </div>
      </header>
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
          <div className={gallery ? "grid grid-cols-2 gap-2 sm:grid-cols-3" : "space-y-1"}>
            {page.items.map((item) => (
              <Button
                key={item.id}
                variant={gallery ? "outline" : "secondary"}
                className={
                  gallery
                    ? "min-w-0 flex-col items-stretch justify-start rounded-xl p-2 text-start"
                    : "w-full justify-start text-left"
                }
                onClick={() => (item.folder ? navigate([...path, item]) : onChoose(item))}
              >
                {gallery ? (
                  <>
                    <LibraryThumbnail item={item} />
                    <span className="flex min-w-0 flex-col gap-1 px-1">
                      <span className="truncate" title={item.name}>
                        {item.name}
                      </span>
                      {item.contentType && item.size !== undefined && (
                        <span aria-hidden="true" className="truncate text-xs text-muted-foreground">
                          {item.contentType === "image/jpeg"
                            ? "JPG"
                            : item.contentType.split("/").at(-1)?.toUpperCase()}
                          {" · "}
                          {formatLibrarySize(item.size)}
                        </span>
                      )}
                    </span>
                  </>
                ) : (
                  <>
                    {item.folder ? <Folder aria-hidden="true" /> : <ImageIcon aria-hidden="true" />}
                    <span className="truncate">{item.name}</span>
                  </>
                )}
              </Button>
            ))}
          </div>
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

function formatLibrarySize(bytes: number) {
  const [size, unit]: [number, string] =
    bytes >= 1_000_000
      ? [bytes / 1_000_000, "megabyte"]
      : bytes >= 1_000
        ? [bytes / 1_000, "kilobyte"]
        : [bytes, "byte"];
  return size.toLocaleString(undefined, { style: "unit", unit, maximumFractionDigits: 1 });
}

function LibraryThumbnail({ item }: { item: AttachmentLibraryItem }) {
  const container = useRef<HTMLSpanElement>(null);
  const [loaded, setLoaded] = useState<{
    preview: AttachmentLibraryItem["preview"];
    url: string;
  }>();
  const [failedUrl, setFailedUrl] = useState<string>();
  const { preview } = item;
  const src =
    typeof preview === "string" ? preview : loaded?.preview === preview ? loaded?.url : undefined;
  useEffect(() => {
    const element = container.current;
    if (typeof preview !== "function" || !element) return;
    let current = true;
    const load = () => {
      void preview().then(
        (url) => {
          if (current) setLoaded({ preview, url });
        },
        () => {},
      );
    };
    const observer =
      typeof IntersectionObserver === "undefined"
        ? undefined
        : new IntersectionObserver(([entry], observer) => {
            if (!entry.isIntersecting) return;
            observer.disconnect();
            load();
          });
    if (observer) observer.observe(element);
    else load();
    return () => {
      current = false;
      observer?.disconnect();
    };
  }, [preview]);

  return (
    <span
      ref={container}
      className="flex aspect-square items-center justify-center overflow-hidden rounded-lg bg-muted text-muted-foreground"
    >
      {src && failedUrl !== src ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          className="size-full object-cover"
          onError={() => setFailedUrl(src)}
        />
      ) : item.folder ? (
        <Folder className="size-4" aria-hidden="true" />
      ) : (
        <ImageIcon className="size-4" aria-hidden="true" />
      )}
    </span>
  );
}
