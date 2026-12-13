import { and, asc, eq, gt, inArray, lte, or } from "drizzle-orm";
import { z } from "zod";

import type { BlogsStorageOptions } from "@/components/plugins/blogs/server";
import { BlogsError } from "@/components/plugins/blogs/utils";
import type { createDriveStorage } from "@/components/plugins/drive/server";
import { driveEntries, driveSpaces } from "@/components/plugins/drive/server/schema";
import type { DriveScope, DriveSpace } from "@/components/plugins/drive/types";
import { DriveError } from "@/components/plugins/drive/utils";
import { matchesPattern, containsPattern, type PluginDatabase } from "@/components/utils/database";

export function createBlogsDriveLibrary<Context>({
  db,
  drive,
  resolveScope,
  maxBytes,
}: {
  db: PluginDatabase;
  drive: ReturnType<typeof createDriveStorage<Context>>;
  resolveScope: (context: Context, scope: DriveScope) => Promise<DriveSpace | null>;
  maxBytes: number;
}) {
  const linkedImages: NonNullable<BlogsStorageOptions<Context>["linkedImages"]> = {
    async read(tx, entryId, limit, actor) {
      const [space] = await tx
        .select({ type: driveSpaces.entityType, id: driveSpaces.entityId, name: driveEntries.name })
        .from(driveEntries)
        .innerJoin(driveSpaces, eq(driveSpaces.id, driveEntries.spaceId))
        .where(eq(driveEntries.id, entryId));
      if (!space) throw new BlogsError("NOT_FOUND");
      const scope = { type: space.type, id: space.id };
      if (actor && !(await resolveScope(actor.context, scope))?.capabilities.download)
        throw new BlogsError("FORBIDDEN");
      try {
        return {
          ...(await drive.readTrustedFile(scope, entryId, Math.min(limit, maxBytes), tx)),
          name: space.name,
        };
      } catch (error) {
        if (
          error instanceof DriveError &&
          ["INVALID", "NOT_FOUND", "FORBIDDEN"].includes(error.code)
        )
          throw new BlogsError(error.code as "INVALID" | "NOT_FOUND" | "FORBIDDEN");
        throw error;
      }
    },
  };
  async function searchImages(context: Context, input: { search: string; cursor?: string }) {
    const query = z
      .object({
        search: z.string().trim().min(1).max(250),
        cursor: z.string().max(4096).optional(),
      })
      .safeParse(input);
    if (!query.success) throw new BlogsError("INVALID");
    let token: { spaceCursor: string | null; offset: number } = { spaceCursor: null, offset: 0 };
    if (query.data.cursor) {
      try {
        token = z
          .object({
            spaceCursor: z.string().nullable(),
            offset: z.number().int().min(0).max(1000000),
          })
          .parse(JSON.parse(query.data.cursor));
      } catch {
        throw new BlogsError("INVALID");
      }
    }
    // Search one authorized directory page at a time, including all its subfolders.
    const spaces = await drive
      .client(context)
      .listSpaces({ cursor: token.spaceCursor ?? undefined });
    const permitted = spaces.items
      .filter((s) => s.capabilities.download)
      .map((s) =>
        and(eq(driveSpaces.entityType, s.scope.type), eq(driveSpaces.entityId, s.scope.id)),
      );
    const rows = permitted.length
      ? await db
          .select({
            id: driveEntries.id,
            name: driveEntries.name,
            contentType: driveEntries.contentType,
            size: driveEntries.size,
            uploadedAt: driveEntries.uploadedAt,
            scope: { type: driveSpaces.entityType, id: driveSpaces.entityId },
          })
          .from(driveEntries)
          .innerJoin(driveSpaces, eq(driveEntries.spaceId, driveSpaces.id))
          .where(
            and(
              or(...permitted),
              eq(driveEntries.kind, "file"),
              eq(driveEntries.state, "ready"),
              inArray(driveEntries.contentType, ["image/jpeg", "image/png", "image/webp"]),
              gt(driveEntries.size, 0),
              lte(driveEntries.size, maxBytes),
              matchesPattern(driveEntries.name, containsPattern(query.data.search)),
            ),
          )
          .orderBy(asc(driveEntries.name), asc(driveEntries.id))
          .limit(51)
          .offset(token.offset)
      : [];
    const next =
      rows.length > 50
        ? { ...token, offset: token.offset + 50 }
        : spaces.nextCursor
          ? { spaceCursor: spaces.nextCursor, offset: 0 }
          : undefined;
    return {
      items: rows.slice(0, 50).map((row) => ({
        ...row,
        uploadedAt: row.uploadedAt?.toISOString(),
      })),
      nextCursor: next && JSON.stringify(next),
    };
  }
  return { linkedImages, searchImages };
}
