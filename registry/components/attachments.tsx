"use client";

import { Dialog } from "@base-ui/react/dialog";
import {
  ChevronRight,
  DownloadIcon,
  LoaderCircleIcon,
  Folder,
  ImageIcon,
  LayoutGridIcon,
  ListIcon,
  PencilIcon,
  Trash2Icon,
  UploadIcon,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type DragEvent,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from "react";

import {
  Lightbox,
  type LightboxCollectionImage,
  type LightboxProps,
} from "@/components/attachments/lightbox";
import { Button, FloatingToolbar, IconButton } from "@/components/buttons";
import { DialogCloseButton } from "@/components/dialog-close-button";
import { Image, type ImageProps } from "@/components/image";
import { LoadingBadge, LoadingSkeleton } from "@/components/loading-indicator";
import { ErrorBadge } from "@/components/status";
import { cn } from "@/components/utils/cn";
import { useMutationAction } from "@/components/utils/use-optimistic-action";

export {
  Lightbox,
  type LightboxProps,
  type LightboxCollectionImage,
} from "@/components/attachments/lightbox";

export interface AttachmentEntry {
  id: string;
  name: string;
}
export interface AttachmentLibraryItem extends AttachmentEntry {
  folder?: boolean;
  contentType?: string;
  size?: number;
  /** ISO timestamp of upload completion, when known. */
  uploadedAt?: string;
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
  list: "List view",
  empty: "No images found.",
  loading: "Loading…",
  failure: "Could not load images.",
  retry: "Retry",
  previous: "Previous",
  next: "Next",
  close: "Close",
  remove: "Remove image",
  photo: "Photo",
  change: "Change",
  alt: "Alternative text",
  rename: "Rename file",
  download: "Download image",
  downloadFailed: "Could not download the image.",
  enlarge: "Click to enlarge",
  imageError: "This image could not be loaded.",
  noImage: "No image",
  uploading: "Uploading…",
  uploaded: "Uploaded",
  failed: "Could not attach image.",
};
type OptionalLabels =
  | "list"
  | "change"
  | "alt"
  | "rename"
  | "download"
  | "downloadFailed"
  | "enlarge"
  | "imageError";
export type AttachmentLabels = Omit<typeof attachmentLabels, OptionalLabels> &
  Partial<Pick<typeof attachmentLabels, OptionalLabels>>;
export type AttachmentStatus = "idle" | "uploading" | "error" | "done";

const emptyPreview = <ImageIcon aria-hidden="true" />;

// Image composition from shadcn/ui Base Attachment, sized for a cover field.
export function Attachment({
  name,
  fileName,
  fileDetails,
  caption,
  description,
  state,
  media,
  removeAction,
  actions,
  stretchActions,
}: {
  name: string;
  fileName?: ReactNode;
  fileDetails?: ReactNode;
  caption?: ReactNode;
  description?: string;
  state: AttachmentStatus;
  media?: ReactNode;
  removeAction?: ReactNode;
  actions?: ReactNode;
  stretchActions?: boolean;
}) {
  const hasPreview = Boolean(media || actions || removeAction);
  return (
    <div
      data-slot="attachment"
      data-state={state}
      data-orientation="vertical"
      className="group/attachment relative flex w-full min-w-0 flex-col gap-2 rounded-xl border border-border bg-card p-2 text-card-foreground focus-within:ring-1 focus-within:ring-ring/50 data-[state=error]:border-destructive/50 data-[state=idle]:border-dashed"
    >
      {(fileName || fileDetails || hasPreview) && (
        <div className="flex min-h-12 items-start gap-2 px-1 py-1 md:min-h-11">
          {(fileName || fileDetails) && (
            <div data-slot="attachment-file" className="min-w-0 flex-1">
              <div data-slot="attachment-file-name" className="text-sm font-medium">
                {fileName ?? <AttachmentName name={name} />}
              </div>
              <div className="text-xs text-muted-foreground">{fileDetails}</div>
            </div>
          )}
        </div>
      )}
      {hasPreview && (
        <div className="relative">
          <div
            data-slot="attachment-media"
            data-variant="image"
            className="relative flex aspect-video max-h-48 w-full items-center justify-center overflow-hidden rounded-lg bg-muted text-muted-foreground"
          >
            {media ?? emptyPreview}
          </div>
          {(actions || removeAction) &&
            (stretchActions ? (
              <div
                data-slot="attachment-actions"
                className="absolute inset-0 flex items-start justify-end gap-1 p-2"
              >
                {actions}
                {removeAction}
              </div>
            ) : (
              <FloatingToolbar data-slot="attachment-actions">
                {actions}
                {removeAction}
              </FloatingToolbar>
            ))}
        </div>
      )}
      <div
        data-slot="attachment-content"
        className="grid min-h-5 min-w-0 grid-cols-[auto_minmax(0,max-content)] items-center gap-x-2 px-1 text-sm leading-tight"
      >
        <span
          data-slot="attachment-title"
          className="min-w-0 truncate font-medium group-data-[state=uploading]/attachment:motion-safe:animate-pulse"
        >
          {caption ?? name}
        </span>
        <div
          data-slot="attachment-description"
          className="flex min-w-0 items-center text-xs wrap-anywhere text-muted-foreground"
        >
          {description && state === "uploading" ? (
            <LoadingBadge label={description} />
          ) : description && state === "error" ? (
            <ErrorBadge polite>{description}</ErrorBadge>
          ) : (
            <output>{description}</output>
          )}
        </div>
      </div>
    </div>
  );
}

export interface AttachmentsProps {
  /** The selected image, using a URL the current viewer may access. */
  image?: { id?: string; name: string; src: string; size?: number; uploadedAt?: string };
  imageComponent?: ComponentType<ImageProps>;
  /** Ordered images available from this preview, including the selected image. */
  previewImages?: readonly LightboxCollectionImage[];
  previewSelection?: LightboxProps["selection"];
  alt?: string;
  onAltChange?: (value: string) => void;
  /** Receives the new filename, including its original extension. The host owns the saved name. */
  onRename?: (name: string) => void;
  altMaxLength?: number;
  locale?: string;
  /** Defaults to true for a selected image. Supply a scope to discard stale downloads. */
  download?: boolean | { scope?: unknown; onError: () => void };
  label: string;
  name?: string;
  fileDetails?: ReactNode;
  caption?: ReactNode;
  media?: ReactNode;
  description?: string;
  state?: AttachmentStatus;
  labels?: Partial<AttachmentLabels>;
  library: AttachmentLibrary;
  actions?: ReactNode;
  onPick: (item: AttachmentEntry) => void;
  onFile?: (file: File) => void;
  onRemove?: () => void;
  onRetry?: () => void;
  readOnly?: boolean;
  disabled?: boolean;
  inputLabel?: string;
}

export function Attachments({
  image,
  imageComponent: PreviewImage = Image,
  previewImages,
  previewSelection,
  alt = "",
  onAltChange,
  onRename,
  altMaxLength = 1000,
  locale,
  download = true,
  label,
  name = image?.name,
  fileDetails,
  caption,
  media,
  description,
  state = name ? "done" : "idle",
  labels: overrides,
  library,
  actions,
  onPick,
  onFile,
  onRemove,
  onRetry,
  readOnly,
  disabled,
  inputLabel,
}: AttachmentsProps) {
  const labels = { ...attachmentLabels, ...overrides };
  const stretchPicker = !image && !disabled && state !== "uploading" && !actions && !onRemove;
  const legend = useRef<HTMLLegendElement>(null);
  const fieldDrop = useFileDrop(readOnly || disabled ? undefined : onFile);

  return (
    <div className="isolate min-w-0" {...fieldDrop.props}>
      <fieldset className="min-w-0 space-y-2">
        <legend ref={legend} tabIndex={-1} className="text-sm font-medium">
          {label}
        </legend>
        <Attachment
          name={name || labels.noImage}
          fileName={
            image && name && onRename && !readOnly && !disabled && state !== "uploading" ? (
              <AttachmentFilenameEditor
                key={image.src}
                name={name}
                label={labels.rename}
                onRename={onRename}
              />
            ) : undefined
          }
          fileDetails={fileDetails ?? (image && <AttachmentMetadata {...image} locale={locale} />)}
          caption={
            caption ??
            (onAltChange ? (
              <AttachmentAltText
                label={label + " · " + labels.alt}
                placeholder={labels.alt}
                value={alt}
                maxLength={altMaxLength}
                disabled={!!(disabled || readOnly)}
                onChange={onAltChange}
              />
            ) : (
              alt || undefined
            ))
          }
          media={
            <>
              {image?.src ? (
                <Lightbox
                  src={image.src}
                  alt={alt}
                  images={previewImages}
                  imageId={image.id}
                  selection={previewSelection}
                  getImageDetails={
                    readOnly
                      ? undefined
                      : (preview) => {
                          const selected = preview.src === image.src;
                          const bytes = selected ? (image.size ?? preview.size) : preview.size;
                          return {
                            title: selected ? name || preview.name || image.name : preview.name,
                            size:
                              bytes === undefined ? undefined : formatLibrarySize(bytes, locale),
                            altLabel: labels.alt,
                          };
                        }
                  }
                  previousLabel={labels.previous}
                  nextLabel={labels.next}
                  closeLabel={labels.close}
                  enlargeLabel={labels.enlarge}
                  imageErrorLabel={labels.imageError}
                  className="size-full"
                >
                  {media ?? (
                    <PreviewImage src={image.src} alt={alt} fill className="object-contain" />
                  )}
                </Lightbox>
              ) : (
                (media ?? emptyPreview)
              )}
              {fieldDrop.dragging && <UploadDropOverlay label={labels.uploadNew} />}
            </>
          }
          state={state}
          stretchActions={stretchPicker}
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
              <>
                {image?.src && download && (
                  <AttachmentDownload
                    key={image.src}
                    image={image}
                    label={labels.download + " — " + label}
                    errorLabel={labels.downloadFailed}
                    disabled={disabled}
                    options={download}
                  />
                )}
                {actions}
                <AttachmentLibraryPicker
                  trigger={
                    image ? (
                      <IconButton label={labels.change + " — " + label}>
                        <PencilIcon aria-hidden="true" />
                      </IconButton>
                    ) : (
                      <Button
                        className={cn(
                          "focus-visible:border-muted-foreground enabled:hover:border-muted-foreground",
                          stretchPicker &&
                            "after:absolute after:inset-0 after:rounded-lg after:content-[''] hover:after:ring-1 hover:after:ring-border hover:after:ring-inset focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset",
                        )}
                        aria-label={labels.photo + " — " + label}
                      >
                        <UploadIcon aria-hidden="true" />
                        {labels.photo}
                      </Button>
                    )
                  }
                  library={library}
                  labels={labels}
                  locale={locale}
                  disabled={disabled}
                  inputLabel={inputLabel}
                  finalFocus={disabled ? legend : undefined}
                  onPick={onPick}
                  onFile={onFile}
                />
              </>
            )
          }
        />
        {onRetry && !readOnly && (
          <Button disabled={disabled} onClick={onRetry}>
            {labels.retry}
          </Button>
        )}
      </fieldset>
    </div>
  );
}

export function AttachmentLibraryPicker({
  trigger,
  library,
  labels: overrides,
  locale,
  disabled,
  inputLabel,
  finalFocus,
  onPick,
  onFile,
  onUpload,
}: Pick<
  AttachmentsProps,
  "library" | "labels" | "locale" | "disabled" | "inputLabel" | "onPick" | "onFile"
> & {
  trigger: ReactElement;
  /** Open a host file chooser for the current library folder. */
  onUpload?: (path: readonly AttachmentEntry[]) => void;
  finalFocus?: Dialog.Popup.Props["finalFocus"];
}) {
  const labels = { ...attachmentLabels, ...overrides };
  const input = useRef<HTMLInputElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  function selectFile(file: File) {
    if (!onFile || disabled) return;
    setOpen(false);
    onFile(file);
  }
  const drop = useFileDrop(onFile && !disabled ? selectFile : undefined);

  return (
    <>
      {onFile && (
        <input
          ref={input}
          className="hidden"
          type="file"
          disabled={disabled}
          accept="image/jpeg,image/png,image/webp"
          aria-label={inputLabel ?? labels.uploadNew}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) selectFile(file);
          }}
        />
      )}
      <Dialog.Root
        open={open && !disabled}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) drop.clear();
        }}
      >
        <Dialog.Trigger render={trigger} disabled={disabled} />
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-50 bg-foreground/40" />
          <Dialog.Popup
            {...drop.props}
            initialFocus={(interaction) => (interaction === "touch" ? true : searchInput.current)}
            finalFocus={finalFocus}
            className="fixed top-1/2 left-1/2 z-50 flex max-h-[85dvh] w-[min(32rem,calc(100%-2rem))] -translate-1/2 flex-col overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-lg"
          >
            <header className="flex shrink-0 items-center justify-between gap-2 px-5 pt-5">
              <Dialog.Title aria-label={labels.library} className="min-w-0 text-lg font-semibold">
                {labels.root}
              </Dialog.Title>
              <DialogCloseButton label={labels.close} />
            </header>
            <div className="relative flex min-h-0 flex-col">
              {open && (
                <LibraryContents
                  searchInput={searchInput}
                  library={library}
                  locale={locale}
                  labels={labels}
                  onUpload={
                    onUpload
                      ? (path) => {
                          setOpen(false);
                          onUpload(path);
                        }
                      : onFile && !disabled
                        ? () => input.current?.click()
                        : undefined
                  }
                  onChoose={(item) => {
                    setOpen(false);
                    onPick(item);
                  }}
                />
              )}
              {drop.dragging && <UploadDropOverlay label={labels.uploadNew} />}
            </div>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}

function AttachmentAltText({
  label,
  placeholder,
  maxLength,
  value,
  disabled,
  onChange,
}: {
  label: string;
  placeholder: string;
  maxLength: number;
  value: string;
  disabled: boolean;
  onChange: (text: string) => void;
}) {
  // Render the initial text on the server. Let the browser manage the caret while editing.
  const [initialText] = useState(value);
  const syncText = useCallback(
    (element: HTMLSpanElement | null) => {
      if (element && element.textContent !== value) element.textContent = value;
    },
    [value],
  );

  function update(element: HTMLSpanElement) {
    const text = element.textContent ? element.innerText.replace(/[\r\n]+/g, " ") : "";
    const next = text.length <= maxLength ? text : value;
    if (element.textContent !== next || element.childElementCount) {
      element.textContent = next;
      element.ownerDocument.getSelection()?.collapse(element, element.childNodes.length);
    }
    onChange(next);
  }

  return (
    <span className="flex items-baseline gap-1">
      <span aria-hidden="true" className="shrink-0 text-muted-foreground">
        alt:
      </span>
      <span
        ref={syncText}
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- Expose the inline editable caption as a named field.
        role="textbox"
        aria-label={label}
        aria-placeholder={placeholder}
        aria-disabled={disabled}
        tabIndex={disabled ? undefined : 0}
        contentEditable={disabled ? false : "plaintext-only"}
        suppressContentEditableWarning
        className="min-h-[1lh] min-w-0 flex-1 wrap-anywhere whitespace-pre-wrap outline-none empty:before:pointer-events-none empty:before:text-muted-foreground empty:before:content-[attr(aria-placeholder)] focus-visible:underline focus-visible:decoration-dotted focus-visible:underline-offset-4"
        onInput={(event) => {
          if (!(event.nativeEvent as InputEvent).isComposing) update(event.currentTarget);
        }}
        onCompositionEnd={(event) => update(event.currentTarget)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.nativeEvent.isComposing) event.preventDefault();
        }}
      >
        {initialText}
      </span>
    </span>
  );
}

function AttachmentDownload({
  image,
  label,
  errorLabel,
  disabled,
  options,
}: {
  image: NonNullable<AttachmentsProps["image"]>;
  label: string;
  errorLabel: string;
  disabled?: boolean;
  options: NonNullable<AttachmentsProps["download"]>;
}) {
  const action = useMutationAction(typeof options === "object" ? options.scope : undefined);
  async function download() {
    const completed = await action.run(
      async () => {
        const response = await fetch(image.src);
        if (!response.ok) throw new Error();
        const blob = await response.blob();
        if (!blob.size || !blob.type.startsWith("image/")) throw new Error();
        return blob;
      },
      (blob) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = image.name;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
    );
    if (!completed && action.isCurrent() && typeof options === "object") options.onError();
  }
  return (
    <>
      {action.error && typeof options !== "object" && <ErrorBadge polite>{errorLabel}</ErrorBadge>}
      <IconButton
        label={label}
        disabled={disabled || action.pending}

        aria-busy={action.pending}
        onClick={() => void download()}
      >
        {action.pending ? (
          <LoaderCircleIcon className="motion-safe:animate-spin" aria-hidden="true" />
        ) : (
          <DownloadIcon aria-hidden="true" />
        )}
      </IconButton>
    </>
  );
}

export function useFileDrop(onFile?: (file: File) => void) {
  const [dragging, setDragging] = useState(false);
  return {
    dragging: !!onFile && dragging,
    clear: () => setDragging(false),
    props: {
      "data-dragging": onFile && dragging ? "" : undefined,
      onDragOver(event: DragEvent<HTMLElement>) {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        event.stopPropagation();
        event.dataTransfer.dropEffect = onFile ? "copy" : "none";
        setDragging(!!onFile);
      },
      onDragLeave(event: DragEvent<HTMLElement>) {
        event.stopPropagation();
        if (!(
          event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)
        )) {
          setDragging(false);
        }
      },
      onDrop(event: DragEvent<HTMLElement>) {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        event.stopPropagation();
        setDragging(false);
        const file = event.dataTransfer.files[0];
        if (file) onFile?.(file);
      },
    },
  };
}

export function UploadDropOverlay({ label }: { label: string }) {
  return (
    <div
      aria-hidden="true"
      data-slot="attachment-drop-overlay"
      className="pointer-events-none absolute inset-0 z-20 m-0 flex flex-col items-center justify-center gap-2 rounded-xl bg-card/65 text-sm font-medium text-foreground backdrop-blur-xs"
    >
      <UploadIcon className="size-4" />
      {label}
    </div>
  );
}

function LibraryContents({
  searchInput,
  library,
  locale,
  labels,
  onUpload,
  onChoose,
}: {
  searchInput: RefObject<HTMLInputElement | null>;
  library: AttachmentLibrary;
  locale?: string;
  labels: typeof attachmentLabels;
  onUpload?: (path: readonly AttachmentEntry[]) => void;
  onChoose: (entry: AttachmentEntry) => void;
}) {
  const [path, setPath] = useState(library.initialPath);
  const [search, setSearch] = useState("");
  const [gallery, setGallery] = useState(true);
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
    <div className="scroll-pt-48 space-y-4 overflow-y-auto px-5 pb-5">
      <div className="sticky top-0 z-10 -mx-5 space-y-4 bg-card px-5 pb-2 backdrop-blur-sm supports-backdrop-filter:bg-card/80">
        <nav
          aria-label={labels.library}
          className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground"
        >
          {[{ id: "", name: library.rootLabel ?? labels.root }, ...path].map((folder, index) => (
            <span key={folder.id} className="inline-flex max-w-full min-w-0 items-center gap-2">
              {index > 0 && <ChevronRight aria-hidden="true" className="size-3 shrink-0" />}
              {index === path.length ? (
                <span aria-current="page" className="font-semibold wrap-anywhere text-foreground">
                  {folder.name}
                </span>
              ) : (
                <Button
                  variant="link"
                  className="min-w-0 px-0 text-start font-normal wrap-anywhere text-muted-foreground hover:text-foreground"
                  onClick={() => navigate(path.slice(0, index))}
                >
                  {folder.name}
                </Button>
              )}
            </span>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <input
            ref={searchInput}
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
            label={gallery ? labels.list : labels.gallery}
            variant="outline"
            className="size-10 md:size-10"
            onClick={() => setGallery((current) => !current)}
          >
            {gallery ? <ListIcon aria-hidden="true" /> : <LayoutGridIcon aria-hidden="true" />}
          </IconButton>
        </div>
      </div>
      <div className="@container min-h-20 space-y-3">
        {failed ? (
          <div className="flex flex-wrap items-center gap-2">
            <ErrorBadge>{labels.failure}</ErrorBadge>{" "}
            <Button onClick={() => setRetry((v) => v + 1)}>{labels.retry}</Button>
          </div>
        ) : !page ? (
          <LoadingBadge label={labels.loading} />
        ) : page.items.length === 0 ? (
          <output>{labels.empty}</output>
        ) : null}
        {/* Match the square thumbnail plus 3rem for the filename, metadata, and gaps. */}
        <div
          className={
            gallery
              ? "grid auto-rows-[minmax(calc((100cqw-2*var(--spacing))/2+3rem),auto)] grid-cols-2 gap-2 sm:auto-rows-[minmax(calc((100cqw-4*var(--spacing))/3+3rem),auto)] sm:grid-cols-3"
              : "space-y-1"
          }
        >
          {onUpload && (
            <Button
              className={
                gallery
                  ? "min-w-0 flex-col rounded-xl border-dashed p-2 wrap-anywhere"
                  : "w-full justify-start border-dashed text-start"
              }
              onClick={() => onUpload(path)}
            >
              <UploadIcon aria-hidden="true" />
              {labels.uploadNew}
            </Button>
          )}
          {!page &&
            !failed &&
            [0, 1, 2].map((row) => (
              <LoadingSkeleton key={row} className={gallery ? "rounded-xl" : "h-10 w-full"} />
            ))}
          {page?.items.map((item) => (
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
                  <span className="flex min-w-0 flex-col gap-1 px-1">
                    <AttachmentName name={item.name} folder={item.folder} />
                    <AttachmentMetadata {...item} locale={locale} />
                  </span>
                  <LibraryThumbnail item={item} />
                </>
              ) : (
                <>
                  {item.folder ? <Folder aria-hidden="true" /> : <ImageIcon aria-hidden="true" />}
                  <AttachmentName name={item.name} folder={item.folder} />
                </>
              )}
            </Button>
          ))}
        </div>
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
    </div>
  );
}

function splitAttachmentName(name: string, folder?: boolean) {
  const dot = name.lastIndexOf(".");
  const hasExtension = !folder && dot > 0 && dot < name.length - 1;
  return hasExtension
    ? { stem: name.slice(0, dot), extension: name.slice(dot) }
    : {
        stem: name,
        extension: "",
      };
}

function AttachmentFilenameEditor({
  name,
  label,
  onRename,
}: {
  name: string;
  label: string;
  onRename: (name: string) => void;
}) {
  const [editingName, setEditingName] = useState<string>();
  const trigger = useRef<HTMLButtonElement>(null);
  const editing = editingName === name;
  const { stem, extension } = splitAttachmentName(name);

  const focusEditor = useCallback((element: HTMLSpanElement | null) => {
    element?.focus();
    element?.ownerDocument.getSelection()?.selectAllChildren(element);
  }, []);

  function keepSingleLine(element: HTMLSpanElement) {
    const text = element.innerText;
    const singleLine = text.replace(/[\r\n]+/g, " ");
    if (text !== singleLine) {
      element.textContent = singleLine;
      element.ownerDocument.getSelection()?.collapse(element, element.childNodes.length);
    }
  }

  function finish(element: HTMLSpanElement) {
    setEditingName(undefined);
    const value = element.innerText.replace(/[\r\n]+/g, " ").trim();
    if (!value || value === "." || value === ".." || /[/\\]/.test(value)) return;
    if (!extension && splitAttachmentName(value).extension) return;
    const next = value + extension;
    if (next !== name) onRename(next);
  }

  return (
    <div className="group/filename flex w-fit max-w-full min-w-0 items-center gap-1">
      {editing ? (
        <span className="flex min-w-0">
          <span
            ref={focusEditor}
            // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- Keep the filename editable in place.
            role="textbox"
            aria-label={label}
            tabIndex={0}
            contentEditable="plaintext-only"
            suppressContentEditableWarning
            enterKeyHint="done"
            spellCheck={false}
            className="min-w-4 truncate outline-none focus-visible:underline focus-visible:decoration-dotted focus-visible:underline-offset-4"
            onInput={(event) => {
              if (!(event.nativeEvent as InputEvent).isComposing)
                keepSingleLine(event.currentTarget);
            }}
            onCompositionEnd={(event) => keepSingleLine(event.currentTarget)}
            onBlur={(event) => finish(event.currentTarget)}
            onKeyDown={(event) => {
              if (
                event.nativeEvent.isComposing ||
                (event.key !== "Enter" && event.key !== "Escape")
              )
                return;
              event.preventDefault();
              event.stopPropagation();
              if (event.key === "Escape") event.currentTarget.textContent = stem;
              // Returning focus to the pencil commits once through the blur handler.
              trigger.current?.focus();
            }}
          >
            {stem}
          </span>
          <span className="shrink-0 whitespace-nowrap">{extension}</span>
        </span>
      ) : (
        <AttachmentName name={name} />
      )}
      <IconButton
        ref={trigger}
        variant="plain"
        label={label}
        tabIndex={editing ? -1 : undefined}
        className={cn(
          "relative inline-grid h-5 w-6 shrink-0 place-items-center rounded-sm text-muted-foreground outline-none after:absolute after:-inset-y-0.5 hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring",
          editing
            ? "pointer-events-none opacity-0"
            : "group-hover/filename:opacity-100 focus-visible:opacity-100 [@media(hover:hover)]:opacity-0",
        )}
        onClick={() => setEditingName(name)}
      >
        <PencilIcon className="size-3.5" aria-hidden="true" />
      </IconButton>
    </div>
  );
}

function AttachmentName({ name, folder }: { name: string; folder?: boolean }) {
  const { stem, extension } = splitAttachmentName(name, folder);
  return (
    <span className="flex min-w-0" title={name}>
      <span className="sr-only">{name}</span>
      <span aria-hidden="true" className="truncate">
        {stem}
      </span>
      {extension && (
        <span aria-hidden="true" className="shrink-0 whitespace-nowrap">
          {extension}
        </span>
      )}
    </span>
  );
}

export function AttachmentMetadata({
  size: bytes,
  uploadedAt,
  locale,
}: {
  size?: number;
  uploadedAt?: string;
  locale?: string;
}) {
  const size = bytes === undefined ? undefined : formatLibrarySize(bytes, locale);
  const timestamp = uploadedAt && Date.parse(uploadedAt);
  const date =
    typeof timestamp === "number" && Number.isFinite(timestamp)
      ? new Intl.DateTimeFormat(locale, {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
          timeZone: "UTC",
        }).format(timestamp)
      : undefined;
  if (!size && !date) return null;
  return (
    <span className="text-xs whitespace-normal text-muted-foreground">
      {size}
      {size && date && " · "}
      {date && (
        <time dateTime={uploadedAt} className="whitespace-nowrap">
          {date}
        </time>
      )}
    </span>
  );
}

function formatLibrarySize(bytes: number, locale?: string) {
  const [size, unit]: [number, string] =
    bytes >= 1_000_000
      ? [bytes / 1_000_000, "megabyte"]
      : bytes >= 1_000
        ? [bytes / 1_000, "kilobyte"]
        : [bytes, "byte"];
  return size.toLocaleString(locale, { style: "unit", unit, maximumFractionDigits: 1 });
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
