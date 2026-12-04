"use client";
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "lucide-react";
import { useRef, useState } from "react";

import {
  Attachments,
  type AttachmentLibrary,
  type AttachmentLibraryItem,
} from "@/components/attachments";
import { Button, IconButton } from "@/components/buttons";
import { Image } from "@/components/image";
import {
  maxProductPhotos,
  productImageSource,
  type ProductMedia,
  type ProductPhoto,
} from "@/components/plugins/products/model";
import { productsLabels } from "@/components/plugins/products/presentation";
import type { ProductFormProps } from "@/components/plugins/products/product-form";
import type { useEditorValidation } from "@/components/utils/editor-form";

type Labels = typeof productsLabels;
type ImageUrl = (src: string) => string;
type Slot = "banner" | "thumbnail" | number;
const emptyPhoto = { src: "", alt: "" };
export type ProductPhotoDetails = Pick<AttachmentLibraryItem, "name" | "size" | "uploadedAt">;

function photoFilename(src: string, fallback: string) {
  const path = src.startsWith("/") ? src.split(/[?#]/, 1)[0] : new URL(src).pathname;
  const name = path.split("/").at(-1);
  if (!name) return fallback;
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}

export function ProductMediaFields({
  media,
  onChange,
  uploadImage,
  imageUrl,
  imageDetails,
  attachmentLabels,
  locale,
  disabled,
  onUploading,
  labels,
  prefix,
  inputClass,
  validation,
}: Pick<
  ProductFormProps,
  "uploadImage" | "imageUrl" | "imageDetails" | "attachmentLabels" | "locale"
> & {
  disabled: boolean;
  media: ProductMedia;
  onChange: (media: ProductMedia) => void;
  onUploading: (busy: boolean) => void;
  labels: Labels;
  prefix: string;
  inputClass: string;
  validation: ReturnType<typeof useEditorValidation>;
}) {
  const [busy, setBusy] = useState<Slot>();
  const [failure, setFailure] = useState<{ slot: Slot; message: string }>();
  const gallery = media.gallery ?? [];
  const [initialMedia] = useState(media);
  const [uploads, setUploads] = useState(() => new Map<string, ProductPhotoDetails>());
  const photos = new Map<string, ProductPhoto>();
  for (const src of uploads.keys()) photos.set(src, { src, alt: "" });
  for (const source of [initialMedia, media]) {
    for (const photo of [source.banner, source.thumbnail, ...(source.gallery ?? [])]) {
      if (photo && productImageSource.safeParse(photo.src).success) photos.set(photo.src, photo);
    }
  }
  function details(src: string) {
    return imageDetails?.(src) ?? uploads.get(src) ?? { name: photoFilename(src, labels.product) };
  }
  const library: AttachmentLibrary = {
    initialPath: [],
    list: async ({ search }) => {
      const query = search.trim().toLocaleLowerCase();
      return {
        items: Array.from(photos.keys(), (src) => ({
          id: src,
          ...details(src),
          preview: imageUrl?.(src) ?? src,
        })).filter((item) => item.name.toLocaleLowerCase().includes(query)),
      };
    },
  };
  function change(slot: Slot, photo?: ProductPhoto) {
    setFailure(undefined);
    if (typeof slot !== "number") {
      onChange({ ...media, [slot]: photo });
    } else {
      const next = gallery.slice();
      if (photo) next[slot] = photo;
      else next.splice(slot, 1);
      onChange({ ...media, gallery: next });
    }
  }
  async function upload(file: File, slot: Slot) {
    if (!uploadImage || disabled || busy !== undefined) return;
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      !file.size ||
      file.size > 10 * 1024 * 1024
    ) {
      setFailure({ slot, message: labels.imageFileError });
      return;
    }
    setBusy(slot);
    setFailure(undefined);
    onUploading(true);
    try {
      const src = productImageSource.parse(await uploadImage(file));
      const uploaded = { name: file.name, size: file.size };
      setUploads((previous) => new Map(previous).set(src, uploaded));
      change(slot, { src, alt: "" });
    } catch {
      setFailure({ slot, message: labels.uploadError });
    } finally {
      setBusy(undefined);
      onUploading(false);
    }
  }
  function field(slot: Slot, title: string, photo?: ProductPhoto) {
    const id = `${prefix}-photo-${slot}`;
    const src = productImageSource.safeParse(photo?.src);
    const error = failure?.slot === slot ? failure.message : undefined;
    return (
      <div key={slot} className="min-w-0 space-y-2">
        <Attachments
          label={title}
          inputLabel={title}
          labels={{
            photo: labels.choosePhoto,
            alt: labels.imageAlt,
            remove: labels.removePhoto,
            close: labels.close,
            ...attachmentLabels,
          }}
          locale={locale}
          image={
            src.success
              ? { ...details(src.data), src: imageUrl?.(src.data) ?? src.data }
              : undefined
          }
          alt={photo?.alt}
          altMaxLength={500}
          onAltChange={photo?.src ? (alt) => change(slot, { ...photo, alt }) : undefined}
          disabled={disabled}
          state={busy === slot ? "uploading" : error ? "error" : undefined}
          description={busy === slot ? labels.uploading : error}
          library={library}
          onFile={uploadImage ? (file) => void upload(file, slot) : undefined}
          onPick={({ id: selectedSrc }) => {
            const selected = photo?.src === selectedSrc ? photo : photos.get(selectedSrc);
            if (selected) {
              change(slot, selected);
              validation.clear(id);
            }
          }}
          onRemove={
            photo
              ? () => {
                  change(slot);
                  validation.clear(id);
                }
              : undefined
          }
        />
        {!uploadImage && (
          <label className="grid gap-1 text-sm">
            <span>
              {labels.imageUrl}
              <span className="sr-only"> — {title}</span>
            </span>
            <input
              {...validation.field(id)}
              className={inputClass}
              autoCapitalize="none"
              spellCheck={false}
              maxLength={2048}
              value={photo?.src ?? ""}
              onChange={(e) => {
                change(slot, { src: e.target.value, alt: photo?.alt ?? "" });
                validation.clear(id);
              }}
            />
            {validation.message(id)}
          </label>
        )}
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <div className="grid items-start gap-4 @md:grid-cols-2">
        {field("banner", labels.banner, media.banner)}
        {field("thumbnail", labels.thumbnail, media.thumbnail)}
      </div>
      <fieldset className="min-w-0 space-y-3">
        <legend className="mb-1 font-medium">{labels.gallery}</legend>
        <div className="grid items-start gap-4 @md:grid-cols-2">
          {gallery.map((photo, index) => field(index, labels.photo(index + 1), photo))}
          {gallery.length < maxProductPhotos &&
            (uploadImage ? (
              field(gallery.length, labels.addPhoto)
            ) : (
              <Button className="w-fit" onClick={() => change(gallery.length, emptyPhoto)}>
                <PlusIcon aria-hidden="true" />
                {labels.addPhoto}
              </Button>
            ))}
        </div>
      </fieldset>
    </div>
  );
}

export function ProductGallery({
  photos,
  imageUrl,
  labels,
  name,
}: {
  photos: readonly ProductPhoto[];
  imageUrl?: ImageUrl;
  labels: Labels;
  name: string;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const index = Math.min(active, photos.length - 1);
  function move(step: number) {
    const element = track.current;
    if (!element) return;
    const target = element.children[(index + step + photos.length) % photos.length];
    const distance = target.getBoundingClientRect().left - element.getBoundingClientRect().left;
    element.scrollBy({ left: distance, behavior: "instant" });
  }
  return (
    <section aria-label={labels.gallery} className="min-w-0 space-y-2">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">{labels.gallery}</h2>
        {photos.length > 1 && (
          <div className="flex items-center gap-2">
            <span
              aria-live="polite"
              aria-atomic="true"
              className="text-sm text-muted-foreground tabular-nums"
            >
              {labels.photoPosition(index + 1, photos.length)}
            </span>
            {([-1, 1] as const).map((step) => {
              const label = step < 0 ? labels.previousPhoto : labels.nextPhoto;
              const Icon = step < 0 ? ChevronLeftIcon : ChevronRightIcon;
              return (
                <IconButton
                  key={step}
                  className="min-h-10 rounded-lg py-2 md:min-h-10"
                  label={label}
                  onClick={() => move(step)}
                >
                  <Icon aria-hidden="true" className="rtl:rotate-180" />
                </IconButton>
              );
            })}
          </div>
        )}
      </div>
      <div
        ref={track}
        className="flex snap-x snap-mandatory overflow-x-auto rounded-xl bg-muted"
        onScroll={(event) => {
          const { scrollLeft, clientWidth } = event.currentTarget;
          if (clientWidth) setActive(Math.round(Math.abs(scrollLeft) / clientWidth));
        }}
      >
        {photos.map((photo, i) => (
          <Image
            key={i}
            src={imageUrl?.(photo.src) ?? photo.src}
            alt={photo.alt || `${name} — ${labels.photo(i + 1)}`}
            width={1080}
            height={720}
            className="aspect-3/2 w-full shrink-0 snap-start object-contain"
          />
        ))}
      </div>
    </section>
  );
}
