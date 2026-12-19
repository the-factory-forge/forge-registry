import { createFileRoute, useLocation, useRouter } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";

import { AttachmentAction } from "@/components/attachment-action";
import {
  AttachmentLibraryPicker,
  Attachments,
  type AttachmentLibrary,
} from "@/components/attachments";
import { AttachmentCrop } from "@/components/attachments/attachment-crop";
import { Button } from "@/components/buttons";
import { ErrorBadge } from "@/components/status";
import { showroomHead } from "@/showroom/seo";
import { ShowroomItemPreview } from "@/showroom/showroom-item-preview";
import { ShowroomIntro, ShowroomPreview } from "@/showroom/showroom-preview";

const photos = [
  { name: "linen-notebook.jpg", alt: "Closed linen notebook", size: 153782 },
  { name: "maple-ruler.jpg", alt: "Maple ruler", size: 109924 },
].map((photo) => ({
  ...photo,
  id: photo.name,
  src: "/showroom/products/" + photo.name,
  uploadedAt: "2026-09-16",
}));

function createPhotoLibrary(items: typeof photos): AttachmentLibrary {
  return {
    initialPath: [],
    list: async ({ search }) => ({
      items: items
        .filter((photo) => photo.name.toLowerCase().includes(search.trim().toLowerCase()))
        .map((photo) => ({ ...photo, preview: photo.src })),
    }),
  };
}

const samplePhotoLibrary = createPhotoLibrary(photos);

function AttachmentExample({ empty = false }: { empty?: boolean }) {
  const { media } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { history } = useRouter();
  const openedHere = useLocation({
    select: ({ state }) => "attachmentPreview" in state && state.attachmentPreview === true,
  });
  const prefix = empty ? "secondary:" : "";
  const mediaId = media?.startsWith(prefix) ? media.slice(prefix.length) : undefined;
  const [items, setItems] = useState(photos);
  const [selected, setSelected] = useState<(typeof photos)[number] | undefined>(
    () => photos.find((photo) => photo.id === mediaId) ?? (empty ? undefined : photos[0]),
  );
  const [error, setError] = useState("");
  const uploads = useRef<string[]>([]);
  useEffect(() => {
    const urls = uploads.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);
  const library = useMemo(() => createPhotoLibrary(items), [items]);

  const previewImages =
    selected?.id === photos[0].id
      ? [
          selected,
          {
            id: "notebook-open",
            src: "/showroom/products/linen-notebook-open.jpg",
            alt: "Open linen notebook",
            name: "linen-notebook-open.jpg",
            size: 99664,
          },
        ]
      : undefined;
  const activeId =
    mediaId === selected?.id || previewImages?.some((photo) => photo.id === mediaId)
      ? mediaId
      : undefined;

  function changePreview(id?: string) {
    if (!id && openedHere) {
      history.back();
      return;
    }
    void navigate({
      search: (previous) => ({ ...previous, media: id ? prefix + id : undefined }),
      state: (previous) => ({ ...previous, attachmentPreview: !!id && (!activeId || openedHere) }),
      replace: !id || !!activeId,
      hash: true,
      hashScrollIntoView: false,
      resetScroll: false,
    });
  }

  function select(photo?: (typeof photos)[number]) {
    setError("");
    setSelected(photo);
  }

  function upload(file: File) {
    if (!file.size || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Choose a JPEG, PNG or WebP image.");
      return;
    }
    const src = URL.createObjectURL(file);
    uploads.current.push(src);
    const photo = {
      id: crypto.randomUUID(),
      src,
      name: file.name,
      size: file.size,
      alt: "",
      uploadedAt: new Date().toISOString(),
    };
    setItems((current) => [...current, photo]);
    select(photo);
  }

  return (
    <Attachments
      label={empty ? "Image without alt text" : "Image with alt text"}
      image={selected}
      previewSelection={{ imageId: activeId, onChange: changePreview }}
      previewImages={previewImages}
      alt={selected?.alt}
      caption={empty && selected ? false : undefined}
      onAltChange={!empty && selected ? (alt) => setSelected({ ...selected, alt }) : undefined}
      onRename={
        selected &&
        ((name) => {
          setSelected({ ...selected, name });
          setItems((current) =>
            current.map((photo) => (photo.id === selected.id ? { ...photo, name } : photo)),
          );
        })
      }
      state={error ? "error" : undefined}
      description={error}
      library={library}
      onFile={upload}
      onPick={({ id }) => select(items.find((photo) => photo.id === id))}
      onRemove={selected ? () => select() : undefined}
    />
  );
}

function AttachmentActionExample() {
  const [status, setStatus] = useState("");

  function selectFiles(selected: readonly File[]) {
    if (selected.length === 0) return;
    if (selected.some((file) => file.size > 500_000_000)) {
      setStatus("Choose files that are 500 MB or smaller.");
      return;
    }
    setStatus(`Selected: ${selected.map((file) => file.name).join(", ")}`);
  }

  return (
    <div className="px-4 pt-6 pb-4 sm:px-8 sm:pt-8 sm:pb-6">
      <div className="grid gap-5 sm:grid-cols-2">
        <AttachmentLibraryPicker
          library={samplePhotoLibrary}
          onPick={(item) => setStatus(`Selected: ${item.name}`)}
          onFile={(file) => selectFiles([file])}
          trigger={
            <AttachmentAction
              kind="file"
              description="Maximum 500 MB per file."
              onDragOver={(event) => {
                if (event.dataTransfer.types.includes("Files")) event.preventDefault();
              }}
              onDrop={(event) => {
                event.preventDefault();
                selectFiles(Array.from(event.dataTransfer.files));
              }}
            />
          }
        />
        <AttachmentAction
          kind="audio"
          description="Maximum duration: 1 min."
          onClick={() =>
            setStatus("Recording simulated. This preview does not access the microphone.")
          }
        />
      </div>
      <output className="mt-2 block min-h-5 text-sm wrap-anywhere text-muted-foreground">
        {status}
      </output>
    </div>
  );
}

function AttachmentCropExample() {
  const image = useRef<HTMLImageElement>(null);
  const [source, setSource] = useState<HTMLCanvasElement>();
  const [result, setResult] = useState<string>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    return () => {
      if (result) URL.revokeObjectURL(result);
    };
  }, [result]);

  function edit() {
    const photo = image.current;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!photo?.naturalWidth || !context) {
      setFailed(true);
      return;
    }
    canvas.width = photo.naturalWidth;
    canvas.height = photo.naturalHeight;
    context.drawImage(photo, 0, 0);
    setFailed(false);
    setSource(canvas);
  }

  return (
    <div className="grid items-center gap-6 px-4 py-6 sm:grid-cols-2 sm:px-8 sm:py-8">
      <img
        ref={image}
        src={result ?? photos[1].src}
        alt={result ? "Edited maple ruler" : photos[1].alt}
        loading="lazy"
        className="aspect-video max-h-48 w-full rounded-lg bg-muted object-contain"
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={edit}>Crop and annotate</Button>
        {result && <Button onClick={() => setResult(undefined)}>Reset image</Button>}
        {failed && <ErrorBadge>Could not open the image. Try again.</ErrorBadge>}
      </div>
      {source && (
        <AttachmentCrop
          source={source}
          onCancel={() => setSource(undefined)}
          onConfirm={(png) => {
            setResult(URL.createObjectURL(png));
            setSource(undefined);
          }}
        />
      )}
    </div>
  );
}

function GalleryPickerExample() {
  const [selectedName, setSelectedName] = useState("");

  return (
    <div className="flex flex-wrap items-center gap-3 px-4 py-6 sm:px-8 sm:py-8">
      <AttachmentLibraryPicker
        library={samplePhotoLibrary}
        trigger={<Button>Open gallery</Button>}
        onPick={({ name }) => setSelectedName(name)}
        onFile={({ name }) => setSelectedName(name)}
      />
      <output className="min-w-0 text-sm wrap-anywhere text-muted-foreground">
        {selectedName && `Selected: ${selectedName}`}
      </output>
    </div>
  );
}

function AttachmentsPage() {
  return (
    <ShowroomPreview>
      <ShowroomIntro title="Attachments">
        Choose files, try the audio note action, or preview, crop and annotate an image.
      </ShowroomIntro>
      <div className="clear-both max-w-4xl space-y-10">
        <ShowroomItemPreview
          id="factory-attachment-actions"
          title="Attachment actions"
          item="@forge/attachment-action"
        >
          <AttachmentActionExample />
        </ShowroomItemPreview>
        <ShowroomItemPreview
          id="factory-image-attachments"
          title="Image attachments"
          item="@forge/attachments"
        >
          <div className="grid items-start gap-6 px-4 py-6 sm:grid-cols-2 sm:px-8 sm:py-8">
            <AttachmentExample />
            <AttachmentExample empty />
          </div>
        </ShowroomItemPreview>
        <ShowroomItemPreview
          id="factory-attachment-crop"
          title="Attachment crop"
          item="@forge/attachment-crop"
        >
          <AttachmentCropExample />
        </ShowroomItemPreview>
        <ShowroomItemPreview
          id="factory-gallery-picker"
          title="Gallery picker"
          item="@forge/attachments"
        >
          <GalleryPickerExample />
        </ShowroomItemPreview>
      </div>
    </ShowroomPreview>
  );
}

export const Route = createFileRoute("/attachments/")({
  validateSearch: (search: Record<string, unknown>): { media?: string } => ({
    media: typeof search.media === "string" ? search.media : undefined,
  }),
  head: () =>
    showroomHead({
      title: "Attachments",
      description:
        "Try file and audio actions, crop and annotate images, or explore the library picker and lightbox.",
      path: "/attachments",
    }),
  component: AttachmentsPage,
});
