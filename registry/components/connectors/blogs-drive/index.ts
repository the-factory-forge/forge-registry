import type { AttachmentLibrary, AttachmentLibraryItem } from "@/components/attachments";
import type { BlogAsset, BlogCoverMedia } from "@/components/plugins/blogs/types";
import { transferDriveUpload, type DriveTransfer } from "@/components/plugins/drive/transfer";
import type { DriveClient, DriveScope } from "@/components/plugins/drive/types";
import { DriveError, safeDownloadUrl } from "@/components/plugins/drive/utils";

export interface BlogDriveHome {
  scope: DriveScope;
  spaceName: string;
  folderId: string;
}
type LibraryImage = Pick<
  AttachmentLibraryItem,
  "id" | "name" | "contentType" | "size" | "uploadedAt"
>;

export type BlogDriveSearch = (input: {
  search: string;
  cursor?: string;
  signal?: AbortSignal;
}) => Promise<{
  items: (LibraryImage & {
    scope?: DriveScope;
  })[];
  nextCursor?: string;
}>;
const imageTypes = ["image/jpeg", "image/png", "image/webp"];

// Provision once with the host's authorized setup client. Ordinary picker reads never create folders.
export async function ensureBlogsDriveHome(
  client: DriveClient,
  scope: DriveScope,
): Promise<BlogDriveHome> {
  async function lookup() {
    let cursor: string | undefined;
    do {
      const page = await client.listEntries({ scope, parentId: null, search: "blogs", cursor });
      const entry = page.items.find((item) => item.name === "blogs");
      if (entry) {
        if (entry.kind !== "folder" || entry.state !== "ready") throw new DriveError("CONFLICT");
        return { scope, spaceName: page.space.name, folderId: entry.id };
      }
      cursor = page.nextCursor;
    } while (cursor);
  }
  const existing = await lookup();
  if (existing) return existing;
  try {
    await client.createFolder({ scope, parentId: null, name: "blogs" });
  } catch (error) {
    if ((error as { code?: string })?.code !== "CONFLICT") throw error;
  }
  const home = await lookup();
  if (!home) throw new DriveError("NOT_FOUND");
  return home;
}

export function createBlogsDriveMedia({
  client,
  home,
  attach,
  searchImages,
  maxBytes,
  transfer = transferDriveUpload,
}: {
  client: DriveClient;
  home: BlogDriveHome;
  attach: BlogCoverMedia["attach"];
  searchImages: BlogDriveSearch;
  maxBytes: number;
  transfer?: DriveTransfer;
}): BlogCoverMedia {
  function imageItem(
    { id, name, contentType, size, uploadedAt }: LibraryImage,
    scope?: DriveScope,
  ): AttachmentLibraryItem {
    return {
      id,
      name,
      contentType,
      size,
      uploadedAt,
      preview: scope
        ? async () => {
            const { url } = await client.getDownload({ scope, entryId: id, preview: true });
            return safeDownloadUrl(url) ?? "";
          }
        : undefined,
    };
  }

  const library: AttachmentLibrary = {
    rootLabel: "Drive",
    initialPath: [
      { id: JSON.stringify(home.scope), name: home.spaceName },
      { id: home.folderId, name: "blogs" },
    ],
    async list({ path, search, cursor, signal }) {
      if (!path.length) {
        if (search.trim()) {
          const page = await searchImages({ search: search.trim(), cursor, signal });
          return { ...page, items: page.items.map((item) => imageItem(item, item.scope)) };
        }
        const page = await client.listSpaces({ cursor, signal });
        return {
          ...page,
          items: page.items
            .filter((s) => s.capabilities.download)
            .map((s) => ({ id: JSON.stringify(s.scope), name: s.name, folder: true })),
        };
      }
      const scope: DriveScope = JSON.parse(path[0].id);
      const page = await client.listEntries({
        scope,
        parentId: path.length > 1 ? path[path.length - 1].id : null,
        search,
        cursor,
        signal,
      });
      if (!page.space.capabilities.download) throw new DriveError("FORBIDDEN");
      return {
        nextCursor: page.nextCursor,
        items: page.items
          .filter(
            (e) =>
              e.state === "ready" &&
              (e.kind === "folder" ||
                (imageTypes.includes(e.contentType) && e.size > 0 && e.size <= maxBytes)),
          )
          .map((e) =>
            e.kind === "folder" ? { id: e.id, name: e.name, folder: true } : imageItem(e, scope),
          ),
      };
    },
  };
  const pendingFiles = new WeakMap<File, { articleId: string; requestId: string }>();
  return {
    library,
    attach,
    async upload({ id, file, requestId }): Promise<BlogAsset> {
      const previous = pendingFiles.get(file);
      if (previous?.articleId === id) requestId = previous.requestId;
      else pendingFiles.set(file, { articleId: id, requestId });
      const input = {
        scope: home.scope,
        parentId: home.folderId,
        requestId,
        name: file.name,
        size: file.size,
        contentType: file.type,
      };
      let ticket;
      try {
        ticket = await client.prepareUpload(input);
      } catch (error) {
        if ((error as { code?: string })?.code !== "CONFLICT") throw error;
        const dot = file.name.lastIndexOf(".");
        const stem = dot > 0 ? file.name.slice(0, dot) : file.name;
        const extension = dot > 0 ? file.name.slice(dot) : "";
        ticket = await client.prepareUpload({
          ...input,
          name: `${stem.slice(0, 200)}-${requestId.slice(0, 8)}${extension}`,
        });
      }
      if (!ticket.entryId) throw new DriveError("INVALID");
      if (!ticket.completed) {
        await transfer(ticket, file, {
          signal: new AbortController().signal,
          onProgress: () => {},
        });
        await client.completeUpload({ scope: home.scope, uploadId: ticket.id });
      }
      const asset = await attach({ id, entryId: ticket.entryId, requestId });
      pendingFiles.delete(file);
      return asset;
    },
  };
}
