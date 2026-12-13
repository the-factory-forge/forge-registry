import { useNavigate, useSearch } from "@tanstack/react-router";
import { z } from "zod";

import {
  ProjectDocuments,
  type ProjectDocumentsProps,
} from "@/components/connectors/projects-drive";
import { ShowroomLink } from "@/showroom/routing";

export const documentsSearch = z.object({
  view: z.literal("list").optional().catch(undefined),
  documentPages: z.array(z.string().min(1).max(4096)).optional().catch(undefined),
});

export function ProjectDocumentsPreview({
  baseHref,
  ...props
}: Pick<
  ProjectDocumentsProps,
  | "project"
  | "client"
  | "transferUpload"
  | "refreshVersion"
  | "manageHref"
  | "locale"
  | "renderFileContent"
> & { baseHref: string }) {
  const { view, documentPages, folder } = useSearch({ strict: false });
  const navigate = useNavigate();
  const update = (values: { view?: "list"; documentPages?: string[] }) => {
    void navigate({
      to: ".",
      search: (previous) => ({ ...previous, ...values }),
      hash: true,
      resetScroll: false,
    });
  };
  return (
    <ProjectDocuments
      {...props}
      parentId={folder}
      linkComponent={ShowroomLink}
      listView={view === "list"}
      cursors={documentPages}
      onListViewChange={(list) => update({ view: list ? "list" : undefined })}
      onCursorsChange={(pages) => update({ documentPages: pages.length ? pages : undefined })}
      getFolderHref={(folderId) => {
        const [path, query] = baseHref.split("?");
        const params = new URLSearchParams(query);
        if (folderId) params.set("folder", folderId);
        if (view) params.set("view", view);
        return path + (params.size ? "?" + params.toString() : "");
      }}
    />
  );
}
