import type { EmployeePhotoFieldProps } from "@/components/plugins/employees/employee-photo-field";

const photoFiles = new Map<
  string,
  { name: string; size: number; uploadedAt?: string; url?: string }
>(
  [
    { name: "linen-notebook.jpg", size: 153782 },
    { name: "linen-notebook-open.jpg", size: 99664 },
    { name: "maple-ruler.jpg", size: 109924 },
  ].map((file) => ["/showroom/products/" + file.name, file]),
);
export function previewImageDetails(src: string) {
  return photoFiles.get(src);
}
export function previewImageUrl(src: string) {
  return photoFiles.get(src)?.url ?? src;
}
export async function uploadPreviewPhoto(file: File) {
  const bitmap = await createImageBitmap(file);
  bitmap.close();
  const src = "/showroom/products/uploads/" + crypto.randomUUID();
  photoFiles.set(src, {
    name: file.name,
    size: file.size,
    uploadedAt: new Date().toISOString(),
    url: URL.createObjectURL(file),
  });
  return src;
}

export const previewPhotoLibrary: NonNullable<EmployeePhotoFieldProps["library"]> = {
  initialPath: [],
  async list({ search }) {
    const query = search.trim().toLowerCase();
    return {
      items: [...photoFiles]
        .filter(([, photo]) => photo.name.toLowerCase().includes(query))
        .map(([id, photo]) => ({ id, ...photo, preview: previewImageUrl(id) })),
    };
  },
  async readFile({ id }) {
    const photo = photoFiles.get(id);
    if (!photo) throw new Error("Unknown library image");
    const response = await fetch(previewImageUrl(id));
    if (!response.ok) throw new Error("Library image unavailable");
    const blob = await response.blob();
    return new File([blob], photo.name, { type: blob.type });
  },
};
