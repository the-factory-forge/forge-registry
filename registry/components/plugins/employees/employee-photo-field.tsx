"use client";

import { UserRoundIcon } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

import {
  attachmentLabels,
  type AttachmentEntry,
  type AttachmentLibrary,
  type AttachmentLabels,
} from "@/components/attachments";
import { Image } from "@/components/image";
import { ImageCropDialog, type ImageCropLabels, type ImageCropSize } from "@/components/image-crop";
import { PhotoPicker } from "@/components/photo-picker";
import { ErrorBadge, LoadingBadge } from "@/components/status";
import { cn } from "@/components/utils/cn";
import { storageFilename } from "@/components/utils/storage-filename";
import { useMutationAction } from "@/components/utils/use-optimistic-action";

const uploadOnlyLibrary: AttachmentLibrary = { initialPath: [], list: async () => ({ items: [] }) };

export const employeePhotoLabels = {
  label: "Employee photo",
  /** @deprecated The photo picker no longer displays helper text. */
  hint: "",
  missing: "No photo",
  choose: "Photo",
  change: "Change photo",
};
export interface EmployeePhotoFieldProps {
  src?: string | null;
  avatar?: ReactNode;
  onUpload: (file: File) => Promise<void>;
  dimensions?: ImageCropSize;
  library?: AttachmentLibrary & { readFile(item: AttachmentEntry): Promise<File> };
  libraryLabels?: Partial<AttachmentLabels>;
  locale?: string;
  labels?: Partial<typeof employeePhotoLabels>;
  cropLabels?: Partial<ImageCropLabels>;
  disabled?: boolean;
  className?: string;
}
/** Optional employee media; the host owns storage, validation and persistence. */
export function EmployeePhotoField({
  src,
  avatar,
  onUpload,
  dimensions = { width: 512, height: 512 },
  library,
  libraryLabels,
  locale,
  labels: overrides,
  cropLabels,
  disabled,
  className,
}: EmployeePhotoFieldProps) {
  const labels = {
    ...employeePhotoLabels,
    choose: avatar ? "Upload photo" : employeePhotoLabels.choose,
    ...overrides,
  };
  const id = `factory-employee-photo-${useId()}`;
  const [file, setFile] = useState<File | null>(null);
  const selection = useMutationAction(library);
  return (
    <div className={cn(avatar ? "shrink-0" : "grid gap-3", className)}>
      <label htmlFor={id} className={avatar ? "sr-only" : "text-sm font-medium"}>
        {labels.label}
      </label>
      <PhotoPicker
        layout={avatar ? "avatar" : "beside"}
        inputId={id}
        inputLabel={labels.label}
        buttonLabel={src ? labels.change : labels.choose}
        disabled={disabled || !!file || selection.pending}
        libraryPicker={{
          library: library ?? uploadOnlyLibrary,
          labels: libraryLabels,
          locale,
          onPick: (item) => {
            if (library) void selection.run(() => library.readFile(item), setFile);
          },
        }}
        onSelect={(picked) => void selection.run(async () => picked, setFile)}
        preview={
          avatar ?? (
            <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted">
              {src ? (
                <Image
                  src={src}
                  alt={labels.label}
                  width={80}
                  height={80}
                  className="size-full object-cover"
                />
              ) : (
                <>
                  <UserRoundIcon aria-hidden="true" className="size-8 text-muted-foreground" />
                  <span className="sr-only">{labels.missing}</span>
                </>
              )}
            </div>
          )
        }
      />
      {selection.pending && (
        <LoadingBadge label={libraryLabels?.loading ?? attachmentLabels.loading} />
      )}
      {selection.error && (
        <ErrorBadge>{libraryLabels?.failure ?? attachmentLabels.failure}</ErrorBadge>
      )}
      {file && (
        <ImageCropDialog
          file={file}
          {...dimensions}
          labels={cropLabels}
          onCancel={() => setFile(null)}
          onConfirm={async (cropped) => {
            await onUpload(
              new File([cropped], storageFilename(cropped.name, "employee", "webp"), {
                type: cropped.type,
              }),
            );
            setFile(null);
          }}
        />
      )}
    </div>
  );
}
