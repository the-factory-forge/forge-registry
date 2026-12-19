"use client";
import { CameraIcon, LoaderCircleIcon, PencilIcon, Trash2Icon } from "lucide-react";
import { useEffect, useLayoutEffect, useId, useRef, useState, type ReactNode } from "react";

import { useActionToast } from "@/components/action-toast";
import { Attachment, AttachmentMetadata } from "@/components/attachments";
import { AttachmentCrop } from "@/components/attachments/attachment-crop";
import { Button, IconButton } from "@/components/buttons";
import { NativeSelect } from "@/components/native-select";
import type { SupportsLabels } from "@/components/plugins/supports/labels";
import {
  SUPPORT_IMAGE_TYPES,
  SUPPORT_MAX_IMAGES,
  SUPPORT_MAX_IMAGE_BYTES,
  supportCreateSchema,
  supportCommentSchema,
} from "@/components/plugins/supports/schema";
import type {
  SupportsClient,
  SupportPriority,
  SupportTicket,
  SupportType,
} from "@/components/plugins/supports/types";
import { inputClass, SupportPrioritySelect, supportError } from "@/components/plugins/supports/ui";
import { ErrorBadge } from "@/components/status";
import { cn } from "@/components/utils/cn";
import { submitFormOnShortcut } from "@/components/utils/dialog-submit";
import { editorActionsClass } from "@/components/utils/editor-form";
import { useMutationAction } from "@/components/utils/use-optimistic-action";

async function captureViewport() {
  const { default: html2canvas } = await import("html2canvas-pro");
  return html2canvas(document.documentElement, {
    x: window.scrollX,
    y: window.scrollY,
    width: window.innerWidth,
    height: window.innerHeight,
    scale: 1,
    logging: false,
    useCORS: true,
    ignoreElements: (element) => element.matches('[role="tooltip"], input[type="password"]'),
  });
}

type SelectedFile = { file: File; requestId: string; url: string; attachmentId?: string };
type ImageEdit =
  | { source: HTMLCanvasElement; entry?: undefined }
  | { source: ImageBitmap; entry: SelectedFile };

function selectFile(file: File): SelectedFile {
  return { file, requestId: crypto.randomUUID(), url: URL.createObjectURL(file) };
}

export function SupportComposer({
  client,
  ticketId,
  labels,
  onCreated,
  onChanged,
  onPendingChange,
  onCancel,
  children,
  actions,
}: {
  client: SupportsClient;
  ticketId?: string;
  labels: SupportsLabels;
  onCreated?: (ticket: SupportTicket) => void;
  onChanged?: () => void;
  onPendingChange?: (pending: boolean) => void;
  onCancel?: () => void;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  const id = `factory-support-composer-${useId()}`;
  const toast = useActionToast();
  const mutation = useMutationAction(client);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [type, setType] = useState<SupportType | "">("");
  const [priority, setPriority] = useState<SupportPriority | null>(null);
  const [editor, setEditor] = useState<ImageEdit>();
  const [preparing, setPreparing] = useState<"screenshot" | SelectedFile>();
  useEffect(
    () => () => {
      if (editor?.entry) editor.source.close();
    },
    [editor],
  );
  const [files, setFiles] = useState<SelectedFile[]>([]);
  const [error, setError] = useState("");
  const previews = useRef<HTMLUListElement>(null);
  const selected = useRef(files);
  useLayoutEffect(() => {
    if (!ticketId && files.length > selected.current.length)
      previews.current?.lastElementChild?.scrollIntoView({ block: "nearest" });
    selected.current = files;
  }, [files, ticketId]);
  const attempt = useRef<{ fingerprint: string; requestId: string } | null>(null);
  useEffect(
    () => () => {
      for (const entry of selected.current) {
        URL.revokeObjectURL(entry.url);
        if (entry.attachmentId) void client.cancelUpload(entry.attachmentId).catch(() => {});
      }
    },
    [client],
  );
  function addImages(additions: File[]) {
    if (
      additions.length + files.length > SUPPORT_MAX_IMAGES ||
      additions.some(
        (file) =>
          !SUPPORT_IMAGE_TYPES.includes(file.type) ||
          !file.size ||
          file.size > SUPPORT_MAX_IMAGE_BYTES,
      )
    ) {
      setError(labels.invalidImages);
      return;
    }
    setError("");
    const entries = additions.map(selectFile);
    setFiles((current) => [...current, ...entries]);
  }

  async function openEditor(entry?: SelectedFile) {
    setPreparing(entry ?? "screenshot");
    setError("");
    try {
      if (entry) {
        const source = await createImageBitmap(entry.file);
        if (!mutation.isCurrent() || source.width * source.height > 40_000_000) {
          source.close();
          if (mutation.isCurrent()) setError(labels.imageError);
          return;
        }
        setEditor({ source, entry });
      } else {
        const source = await captureViewport();
        if (mutation.isCurrent()) setEditor({ source });
      }
    } catch {
      if (mutation.isCurrent()) setError(entry ? labels.imageError : labels.screenshotError);
    } finally {
      if (mutation.isCurrent()) setPreparing(undefined);
    }
  }

  async function changeImage(entry: SelectedFile, replacement?: File) {
    setError("");
    // A failed submission may have already uploaded the original bytes.
    return mutation.run(
      async () => {
        if (entry.attachmentId) await client.cancelUpload(entry.attachmentId);
      },
      () => {
        const next = replacement && selectFile(replacement);
        URL.revokeObjectURL(entry.url);
        setFiles((values) =>
          next
            ? values.map((value) => (value === entry ? next : value))
            : values.filter((value) => value !== entry),
        );
      },
    );
  }

  async function confirmImage(blob: Blob) {
    if (!editor || !mutation.isCurrent()) return;
    const entry = editor.entry;
    const name = entry ? entry.file.name.replace(/\.[^.]+$/, "") || "image" : "screenshot";
    const file = new File([blob], name + ".png", { type: blob.type });
    if (entry) {
      if (!(await changeImage(entry, file))) throw new Error("Could not replace the attachment");
    } else {
      addImages([file]);
    }
    if (mutation.isCurrent()) setEditor(undefined);
  }

  async function submit() {
    if (mutation.pending || preparing || editor) return;
    setError("");
    const value = {
      title,
      description: body,
      type,
      priority: priority ?? undefined,
      body,
      id: ticketId,
      attachmentIds: files.map((file) => file.requestId),
      requestId: "validate",
    };
    if (!(ticketId ? supportCommentSchema : supportCreateSchema).safeParse(value).success) {
      setError(labels.invalid);
      return;
    }
    onPendingChange?.(true);
    const accepted = await mutation.run(
      async () => {
        for (const entry of files) {
          if (!mutation.isCurrent()) throw new Error("Composer departed");
          if (!entry.attachmentId) {
            const file = await client.upload({ requestId: entry.requestId, file: entry.file });
            entry.attachmentId = file.id;
            if (!mutation.isCurrent()) {
              void client.cancelUpload(file.id).catch(() => {});
              throw new Error("Composer departed");
            }
          }
        }
        const attachmentIds = files.map((file) => file.attachmentId!);
        const fingerprint = JSON.stringify([title, body, type, priority, attachmentIds]);
        if (attempt.current?.fingerprint !== fingerprint)
          attempt.current = { fingerprint, requestId: crypto.randomUUID() };
        const requestId = attempt.current.requestId;
        if (ticketId) {
          await client.comment({ id: ticketId, body, attachmentIds, requestId });
          return undefined;
        }
        return client.create(
          supportCreateSchema.parse({
            title,
            description: body,
            type,
            priority: priority ?? undefined,
            attachmentIds,
            requestId,
          }),
        );
      },
      (created) => {
        for (const entry of files) URL.revokeObjectURL(entry.url);
        selected.current = [];
        setFiles([]);
        setTitle("");
        setBody("");
        setType("");
        setPriority(null);
        attempt.current = null;
        toast(created ? labels.created : labels.posted);
        if (created) onCreated?.(created);
        else onChanged?.();
      },
    );
    if (mutation.isCurrent()) {
      onPendingChange?.(false);
      if (!accepted) setError(labels.saveError);
    }
  }
  const failure = mutation.error ? supportError(mutation.error, labels) : error;
  return (
    <div
      className={ticketId ? undefined : "min-h-0 flex-1"}
      onKeyDownCapture={submitFormOnShortcut}
    >
      <form
        className={ticketId ? "space-y-6" : "flex h-full flex-col"}
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
        aria-busy={mutation.pending || !!preparing}
      >
        {children}
        <fieldset
          disabled={mutation.pending}
          className={cn(
            "min-w-0 space-y-4",
            !ticketId && "min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6",
          )}
        >
          {!ticketId && (
            <>
              <div className="space-y-2">
                <label htmlFor={`${id}-title`} className="text-sm font-medium">
                  {labels.ticketTitle} <span aria-hidden="true">*</span>
                </label>
                <input
                  id={`${id}-title`}
                  className={inputClass}
                  required
                  maxLength={200}
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                />
              </div>
              <div className={cn("grid gap-4", client.setPriority && "sm:grid-cols-2")}>
                <div className="space-y-2">
                  <label htmlFor={`${id}-type`} className="text-sm font-medium">
                    {labels.type} <span aria-hidden="true">*</span>
                  </label>
                  <NativeSelect
                    id={`${id}-type`}
                    required
                    className={inputClass}
                    value={type}
                    onChange={(event) => setType(event.target.value as SupportType)}
                  >
                    <option value="">{labels.chooseType}</option>
                    {(["bug", "feature", "support"] as const).map((value) => (
                      <option key={value} value={value}>
                        {labels[value]}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                {client.setPriority && (
                  <SupportPrioritySelect value={priority} onChange={setPriority} labels={labels} />
                )}
              </div>
            </>
          )}
          <div className="space-y-2">
            <label htmlFor={`${id}-body`} className="text-sm font-medium">
              {ticketId ? labels.reply : labels.description}{" "}
              {!ticketId && <span aria-hidden="true">*</span>}
            </label>
            <textarea
              id={`${id}-body`}
              className={cn(
                inputClass,
                "resize-y placeholder:text-muted-foreground",
                ticketId ? "min-h-32" : "min-h-36",
              )}
              placeholder={!ticketId && type ? labels[`${type}DescriptionPlaceholder`] : undefined}
              required={!ticketId}
              maxLength={5000}
              value={body}
              onChange={(event) => setBody(event.target.value)}
              aria-describedby={`${id}-markdown`}
            />
            <p id={`${id}-markdown`} className="text-xs text-muted-foreground">
              {labels.markdown}
            </p>
          </div>
          <div className="space-y-2">
            <label htmlFor={`${id}-images`} className="text-sm font-medium">
              {labels.images}
            </label>
            <div className="flex items-center gap-2">
              <input
                id={`${id}-images`}
                type="file"
                multiple
                accept={SUPPORT_IMAGE_TYPES.join(",")}
                className={cn(
                  inputClass,
                  "cursor-pointer file:mr-3 file:cursor-pointer file:border-0 file:bg-transparent file:text-sm file:text-foreground",
                )}
                aria-describedby={`${id}-limits`}
                disabled={!!preparing}
                onChange={(event) => {
                  addImages(Array.from(event.target.files ?? []));
                  event.target.value = "";
                }}
              />
              {!ticketId && (
                <IconButton
                  className="md:size-10"
                  label={preparing === "screenshot" ? labels.capturing : labels.screenshot}
                  disabled={!!preparing || files.length >= SUPPORT_MAX_IMAGES}
                  onClick={() => void openEditor()}
                >
                  {preparing === "screenshot" ? (
                    <LoaderCircleIcon aria-hidden="true" className="motion-safe:animate-spin" />
                  ) : (
                    <CameraIcon aria-hidden="true" />
                  )}
                </IconButton>
              )}
            </div>
            <p id={`${id}-limits`} className="text-xs text-muted-foreground">
              {labels.imagesHint}
            </p>
          </div>
          {files.length > 0 && (
            <ul ref={previews} aria-live="polite" className="flex flex-wrap gap-3">
              {files.map((entry) => (
                <li key={entry.requestId} className="w-48 max-w-full">
                  <Attachment
                    name={entry.file.name}
                    fileDetails={<AttachmentMetadata size={entry.file.size} />}
                    caption={false}
                    state="done"
                    media={
                      <img
                        src={entry.url}
                        alt={entry.file.name}
                        className="size-full object-contain"
                      />
                    }
                    actions={
                      <IconButton
                        label={`${labels.editImage}: ${entry.file.name}`}
                        disabled={!!preparing}
                        onClick={() => void openEditor(entry)}
                      >
                        {preparing === entry ? (
                          <LoaderCircleIcon
                            aria-hidden="true"
                            className="motion-safe:animate-spin"
                          />
                        ) : (
                          <PencilIcon aria-hidden="true" />
                        )}
                      </IconButton>
                    }
                    removeAction={
                      <IconButton
                        variant="destructive"
                        label={`${labels.remove}: ${entry.file.name}`}
                        disabled={!!preparing}
                        onClick={() => void changeImage(entry)}
                      >
                        <Trash2Icon aria-hidden="true" />
                      </IconButton>
                    }
                  />
                </li>
              ))}
            </ul>
          )}
        </fieldset>
        {failure && (
          <div className={ticketId ? undefined : "px-4 pb-3 sm:px-6"}>
            <ErrorBadge>{failure}</ErrorBadge>
          </div>
        )}
        <div
          className={cn(
            "flex flex-wrap justify-end gap-2",
            ticketId
              ? editorActionsClass
              : "shrink-0 border-t border-border px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6",
          )}
        >
          {actions}
          {onCancel && (
            <Button disabled={mutation.pending} onClick={onCancel}>
              {labels.cancel}
            </Button>
          )}
          <Button variant="primary" type="submit" disabled={mutation.pending || !!preparing}>
            {mutation.pending ? labels.saving : ticketId ? labels.post : labels.create}
          </Button>
        </div>
      </form>
      {editor && (
        <AttachmentCrop
          source={editor.source}
          labels={{
            title: editor.entry ? labels.editImage : labels.editScreenshot,
            close: labels.close,
            cancel: labels.cancel,
            ...labels.crop,
            ...(editor.entry && {
              confirm: labels.saveImage,
              confirmFull: labels.saveImage,
              error: labels.editImageError,
            }),
          }}
          maxBytes={SUPPORT_MAX_IMAGE_BYTES}
          onCancel={() => setEditor(undefined)}
          onConfirm={confirmImage}
        />
      )}
    </div>
  );
}
