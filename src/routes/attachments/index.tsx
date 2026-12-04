import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";

import { Attachments, type AttachmentLibrary } from "@/components/attachments";
import { showroomHead } from "@/showroom/seo";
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

function AttachmentExample({ empty = false }: { empty?: boolean }) {
  const [items, setItems] = useState(photos);
  const [selected, setSelected] = useState<(typeof photos)[number] | undefined>(
    empty ? undefined : photos[0],
  );
  const [error, setError] = useState("");
  const uploads = useRef<string[]>([]);
  useEffect(() => {
    const urls = uploads.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);
  const library = useMemo<AttachmentLibrary>(
    () => ({
      initialPath: [],
      list: async ({ search }) => ({
        items: items
          .filter((photo) => photo.name.toLowerCase().includes(search.trim().toLowerCase()))
          .map((photo) => ({ ...photo, preview: photo.src })),
      }),
    }),
    [items],
  );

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
      id: src,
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
      previewImages={
        selected?.id === photos[0].id
          ? [
              selected,
              {
                id: "notebook-open",
                src: "/showroom/products/linen-notebook-open.jpg",
                alt: "Open linen notebook",
              },
            ]
          : undefined
      }
      alt={selected?.alt}
      caption={empty && selected ? false : undefined}
      onAltChange={!empty && selected ? (alt) => setSelected({ ...selected, alt }) : undefined}
      state={error ? "error" : undefined}
      description={error}
      library={library}
      onFile={upload}
      onPick={({ id }) => select(items.find((photo) => photo.id === id))}
      onRemove={selected ? () => select() : undefined}
    />
  );
}

function AttachmentsPage() {
  return (
    <ShowroomPreview>
      <ShowroomIntro title="Attachments">
        Choose an image from the library or upload one. Open the image for a full-size preview.
      </ShowroomIntro>
      <div className="grid max-w-4xl items-start gap-6 sm:grid-cols-2">
        <AttachmentExample />
        <AttachmentExample empty />
      </div>
    </ShowroomPreview>
  );
}

export const Route = createFileRoute("/attachments/")({
  head: () =>
    showroomHead({
      title: "Attachments",
      description: "An image attachment card with a library picker and full-size preview.",
      path: "/attachments",
    }),
  component: AttachmentsPage,
});
