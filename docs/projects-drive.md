# Projects–Drive connector

`@forge/projects-drive` installs the optional composition of Projects and Drive.
The project Documents tab reads and writes the existing Drive space with `{ type: "project", id: project.id }`.
Base Projects and Drive remain independently installable. There is no customer
file space, new storage schema or automatic folder provisioning.

```sh
pnpm dlx shadcn add @forge/projects-drive
```

```tsx
import { ProjectDocuments } from "@/components/connectors/projects-drive";

<ProjectDetailPage
  {...projectPageProps}
  project={project}
  driveContent={
    <ProjectDocuments
      project={project}
      client={driveClient}
      parentId={folderId}
      getFolderHref={getProjectFolderHref}
      listView={listView}
      onListViewChange={setListView}
      cursors={pageCursors}
      onCursorsChange={setPageCursors}
      manageHref={projectFileManagerHref}
      linkComponent={HostLink}
    />
  }
/>;
```

`ProjectDocuments` provides a gallery and list, file picker with folder browsing,
multi-file upload and a one-minute audio recorder. Staff can review and name a
recording before saving it. The gallery uses authorized JPEG, PNG and WebP
previews. Uploads preserve the supplied file bytes. The server listing supplies
the upload limit and capabilities. Bind the view and cursor history to host URL
state. The optional `manageHref` links to full folder management and trash.

`ProjectDrive` continues to supply the full browser for existing hosts.
`ProjectDriveProps` accepts the existing `DriveBrowserProps` except `scope`, plus
`project: Pick<Project, "id">`. It preserves labels, locale, selection, upload,
rename and navigation behavior. Changing the project remounts the browser so
folder state and pending UI cannot leak between projects. Folder changes within
a project retain the existing Drive lifecycle. `projectDriveScope(project)` is
also exported from the browser entrypoint and the non-visual `/scope` entrypoint
for host scope resolvers.

The host supplies a stable authenticated `DriveClient`, validated URL folder
state and folder links. The optional rename callback updates the host project;
read-only hosts omit it. File permissions and project existence must be checked
in the server's scope resolver on every operation. A supplied project ID never
grants access. Reuse `@forge/drive-storage` when suitable, following its existing
[storage and adoption guide](./drive.md); installation applies no migration and
moves no deployed objects.

The [showcase](https://registry.the-corner.swiss/connectors/projects-drive) uses the
existing in-memory Drive adapter. It opens Documents with project files and a sample photo. Manage files opens the
full browser for folder operations and recovery. The original
Projects showroom also uses the connector. Both previews reset on reload.

## Optional file content

`ProjectDocuments.renderFileContent(entry, scope)` renders host-supplied content
inside ready files only when the listing grants download permission. Install
[Drive transcription](./drive-transcription.md) to add audio playback and saved
transcripts. Projects–Drive does not import Agents or the transcription connector;
source reads and writes still require server authorization.
