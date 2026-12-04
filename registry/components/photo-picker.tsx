"use client";
import { UploadIcon } from "lucide-react";
import { useRef, type ComponentProps, type ReactNode } from "react";

import { AttachmentLibraryPicker } from "@/components/attachments";
import { Button, IconButton } from "@/components/buttons";
import { cn } from "@/components/utils/cn";

export interface PhotoPickerProps {
  preview: ReactNode;
  libraryPicker?: Pick<
    ComponentProps<typeof AttachmentLibraryPicker>,
    "library" | "onPick" | "labels" | "locale"
  >;
  onSelect: (file: File) => void;
  layout?: "beside" | "overlay" | "avatar";
  inputId?: string;
  inputLabel?: string;
  buttonLabel?: string;
  buttonAriaLabel?: string;
  disabled?: boolean;
}

export function PhotoPicker({
  preview,
  libraryPicker,
  onSelect,
  layout = "beside",
  inputId,
  inputLabel,
  buttonLabel = "Photo",
  buttonAriaLabel,
  disabled,
}: PhotoPickerProps) {
  const input = useRef<HTMLInputElement>(null);
  const openPicker = libraryPicker ? undefined : () => input.current?.click();

  const triggerId = libraryPicker ? inputId : undefined;
  const trigger =
    layout === "avatar" ? (
      <IconButton
        id={triggerId}
        label={buttonAriaLabel ?? buttonLabel}
        variant="plain"
        className="group/avatar absolute inset-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
        disabled={disabled}
        onClick={openPicker}
      >
        <span className="absolute end-0 bottom-0 grid size-7 place-items-center rounded-full border border-border bg-background text-foreground group-hover/avatar:opacity-100 group-focus-visible/avatar:opacity-100 [@media(hover:hover)_and_(pointer:fine)]:opacity-0">
          <UploadIcon aria-hidden="true" className="size-4" />
        </span>
      </IconButton>
    ) : (
      <Button
        id={triggerId}
        className={cn("min-w-0 py-2", layout === "overlay" && "absolute right-2 bottom-2")}
        aria-label={buttonAriaLabel}
        disabled={disabled}
        onClick={openPicker}
      >
        <UploadIcon aria-hidden="true" className="size-4 shrink-0" />
        {buttonLabel}
      </Button>
    );

  return (
    <div className={layout === "beside" ? "flex items-center gap-4" : "relative"}>
      {preview}
      {libraryPicker ? (
        <AttachmentLibraryPicker
          {...libraryPicker}
          trigger={trigger}
          inputLabel={inputLabel}
          disabled={disabled}
          onFile={onSelect}
        />
      ) : (
        <>
          {trigger}
          <input
            ref={input}
            id={inputId}
            aria-label={inputLabel}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={disabled}
            className="hidden"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) onSelect(file);
            }}
          />
        </>
      )}
    </div>
  );
}
