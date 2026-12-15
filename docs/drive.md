# Drive

`@forge/drive` installs a standalone spaces directory and an embeddable file
browser at `@components/plugins/drive`. It has no customer, project, server,
storage, or authentication dependency. `@forge/drive-storage` is an optional
Node server companion using file-backed SQLite through Drizzle and a private,
unversioned S3-compatible bucket.

Table pagination uses [`@forge/table-pagination`](./table-pagination.md), included
as a dependency. Spaces, files, trash and the restore destination picker show
the current page and navigate backward one visited page at a time. Search, sort
and folder changes reset paging. No total is displayed because `DriveClient`
returns cursors. Host paging callbacks stay compatible; translate the new
`previous` label, which replaces the `first` label in these controls.

## Folder navigation

Hosts may observe the current scope, folder, search, trash view and selected
entries through `onViewChange`; unmount reports `undefined`. Keep the callback stable.
Increment `refreshVersion` after an external change to refresh the listing and
tree. These optional props support browser-assistant context without installing
WebMCP or changing Drive permissions.

The file browser uses [`SubpageSidebar`](./subpage-sidebar.md) for the space root,
a nested folder tree and optional Trash. The root link uses the same space name
as the breadcrumb, including after renaming. The breadcrumb stays above the local
navigation and file table; search stays inside the table panel. At the space root,
embedded browsers omit this row when neither `backHref` nor `onRenameSpace`
is supplied: the sidebar already names the space. Subfolder breadcrumbs remain
available, and standalone navigation and inline space renaming keep their row. On mobile,
**Drive navigation** opens the drawer. The tree reads one authorized cursor page
at a time and loads children when expanded. While a listing loads, its parent
folder icon becomes a spinner, with loading text available only to screen readers.
The icon keeps its size and stops spinning for reduced-motion users. Listing
errors keep their visible retry feedback.
The root and folder links use `getFolderHref` and the host link adapter. Within a
space, changing folders keeps the browser and sidebar mounted, preserving expanded
branches and loaded tree pages. Only the destination listing loads; mutations and
client replacement still refresh the tree. Supply a router link adapter for client-side
navigation and keep the host browser instance mounted across folder URLs. Folder
changes reset folder-specific controls, cancel pending uploads and close folder-bound
Undo controls. Trash
keeps the existing recovery flow and only appears with all required trash methods.

Folder links show an open folder on hover or keyboard focus. Expanded and active
tree folders stay open. Icons keep a fixed footprint, and reduced-motion users
get an immediate state change without the crossfade. Pending folders retain their
closed icon until navigation is available.

Translate `navigation`, `closeNavigation`, `expandFolder`, `collapseFolder`, and
`loadMoreFolders` through the existing labels prop. Navigation uses the existing
client reads. Favorites, recent changes and sharing
from the reference application are outside this navigation change.

## Folder action menu

Create folders and upload files through Add in the root or folder menu. The file
browser has no separate creation/upload toolbar; drag-and-drop stays available.

The named space root also has a three-dot menu, including when it has no child
folders. Its Add actions target the space root even while another folder or Trash
is open. Rename uses the host's optional `onRenameSpace` callback. Download saves
the whole space as a ZIP using the same limits below. Read-only spaces retain
Download. Space duplication and deletion are host-record operations and are not
offered by the Drive menu.

The root's dots remain visible. Child-folder dots appear when their row is hovered
or contains keyboard focus, and stay visible while the menu is open. Touch devices
keep all dots visible. The controls keep their space so folder labels do not shift.

Each loaded folder in the tree has a three-dot menu for permitted actions:
Add > Upload file / Upload folder / Folder, Rename, Duplicate, Download and Move to trash. The menu
acts on that folder even when the table shows another folder. It supports touch
and keyboard navigation and uses the host theme. Rename and trash reuse the
existing dialogs. Trashing requires the complete optional trash integration;
this menu never substitutes permanent deletion for Move to trash.

Add > Folder reuses the short creation dialog and creates a child of the selected
folder. It is available with folder-creation permission even without upload
permission. Download remains available to users with download-only access.

Download saves one ZIP named after the selected folder, including its nested
files and empty folders. It reads every cursor page through `listEntries` and
uses `getDownload` for each file, preserving the existing server authorization.
Signed file URLs must permit browser GET requests from the host origin through
CORS, as in the companion's `cors.json`. The browser fetches these URLs without
cookies; they must authorize the read themselves.

The lazy-loaded `fflate` dependency creates the ZIP in browser memory. Downloads
are limited to 100 MB of uncompressed files, 1,000 entries including folders, and
100 nested levels. Translate `DOWNLOAD_LIMIT` for the limit error. Larger trees
can be downloaded as smaller subfolders or individual files. Failed reads,
revoked permissions and changed or invalid entries produce an error toast and
no partial ZIP; leaving the browser cancels active archive reads. This is not an
atomic snapshot of concurrent edits. No new client method or schema is required.

Translate `add`, `uploadFile`, `uploadFolder`, `duplicate`, `duplicateName` and
`duplicated` alongside the existing action labels. Duplicate asks for an available
sibling name, initially supplied by `duplicateName`. Failed forms retain the name
and allow retry. Trashing the open folder or an ancestor shows a link to its parent;
Undo restores the browser's location and contents.

Hosts enable the new actions by forwarding these optional authenticated methods:

- `prepareFolderUpload({ ...uploadInput, relativePath })`, returning the same
  upload ticket as `prepareUpload`. The path includes the selected directory and
  filename, such as `Bills/2026/receipt.pdf`. Require upload and folder-creation
  permissions. The companion validates every segment and the total folder depth,
  creates missing folders under the target folder, and reuses matching ready
  folders. It rejects conflicting files without overwriting them. Each file keeps
  its request ID, target folder and path on retry; completion and cancellation
  use the existing methods.
- `duplicateEntry({ scope, entryId, name })`, requiring download, upload and
  folder-creation permissions. The companion copies the complete ready subtree
  into a sibling with fresh entry IDs in one database transaction. In-progress
  uploads, pending deletion, cross-space IDs and occupied names are rejected.

Both methods remain optional in `DriveClient`; adapters without them keep working
and omit the corresponding menu actions. Forward them through an explicit
transport allowlist with validated inputs and fresh session authorization. The
server rechecks every permission under the space lock. No schema migration is
needed. The showroom implements both methods in its in-memory adapter.

Directory selection uses the browser's directory file picker. It preserves paths
for selected files, including nested folders, and uses the existing two-transfer
queue. Empty directories are not supplied by this picker. Cancelled or failed
batches can leave folders and completed files; per-file Retry and Cancel remain
available. Folder drag-and-drop remains unsupported and points to Upload folder.

The storage companion shares immutable object bytes between duplicated entries.
Names, folder relationships, trash state and entry IDs are independent. Permanent
cleanup removes an object only after its last entry reference, including trash,
is removed. Back up metadata and objects together. Deploy the updated companion
to all writers and maintenance workers before enabling duplication; reverting to
older cleanup code after creating copies can delete bytes still used by a copy.

## Install and entrypoints

Configure the `@forge` namespace as described in the root README, then run:

```sh
pnpm dlx shadcn@4.24.1 add @forge/drive
# Optional; also installs the browser contract transitively:
pnpm dlx shadcn@4.24.1 add @forge/drive-storage
```

Browser exports: `DrivePage`, `DriveBrowser`, their props, `DriveClient`,
`DriveScope`, `DriveSpace`, `DriveEntry`, `DriveTrashEntry`, `DriveTrashResult`, `DriveSort`, capabilities, pagination, upload and
label types, `DriveError`, and the default XHR `transferDriveUpload`.
Server exports live **only** at `@/components/plugins/drive/server`:
`createDriveStorage`, `driveSpaces`, `driveEntries`, `driveUploads`, `driveCopyWatches`, and
configuration/database/transaction types. Never import the server entrypoint
into a client component or bundle credentials with the browser.

## Spaces and composition

A space is identified by `{ type: string, id: string }`. The host defines entity
types, record names, links, and permissions. Each project has its own space.
Customers reach files through their projects; customers have no Drive tab or
separate file space. Records with no files can appear in the directory without
a persisted `drive_space` row.

```tsx
import { DriveBrowser, DrivePage } from "@/components/plugins/drive";

<DrivePage
  client={authenticatedDriveClient}
  getSpaceHref={({ scope }) =>
    `/drive/${encodeURIComponent(scope.type)}/${encodeURIComponent(scope.id)}`
  }
  linkComponent={RouterLink}
/>;

const browser = (
  <DriveBrowser
    client={authenticatedDriveClient}
    scope={{ type: "project", id: project.id }}
    parentId={validatedFolderId ?? null}
    getFolderHref={(folderId) =>
      `/projects/${project.id}/drive${folderId ? `?folder=${encodeURIComponent(folderId)}` : ""}`
    }
    linkComponent={RouterLink}
  />
);
<ProjectDetailPage {...projectPageProps} driveContent={browser} />;
```

Customers keep their About/Projects/Sync tabs. Their Projects tab can link to a
project's Drive section. Other plugins can embed the same browser with their own
scope; the reusable Drive contract remains independent of projects and customers.
Validate customer-context return links against the project's actual owner in
the host adapter.

All labels, including validation messages and count formatters, can be replaced
via `labels`. Use `locale` for file sizes and dates; dates use UTC for consistent
SSR. Use `className` and the host's semantic theme tokens. Navigation defaults
to the Link shim. No router, query, auth, or notification library is needed.

The browser uses one breadcrumb for the directory, space and nested folders.
`backHref` supplies the optional Drive directory link. Ancestors navigate through
`getFolderHref`; clicking the current title edits its name inline when permitted.
Keyboard users can focus the title and press Enter or Space to edit. Enter or
leaving the field saves; Escape cancels. The field selects the current name,
retains failed drafts for retry, and prevents duplicate saves while pending.
Folder renames use `client.rename` and the space's rename capability.

To rename the space's host record, supply `onRenameSpace(name): Promise<void>`
only when the current user can rename it. The callback must validate the name,
recheck server authorization, persist the record and invalidate host queries so
`listEntries` and `listSpaces` return its new name. Without this callback the
space has no editable title or rename action, independently of file permissions.
Failed renames keep the entered name for retry and show an error toast. Existing adapters need no changes unless
they want to enable space renaming; the storage companion does not rename host records.

Folder creation, rename, deletion, and download confirmations appear as
bottom-right toasts using the shared [`@forge/action-toast`](./action-toast.md) renderer. They dismiss
after five seconds, pause while hovered or focused, and can be closed with the
translated `close` label. Standalone browsers provide the shared toast context;
embedded browsers join the host's existing queue. Uploads share that fixed toast area, with per-file
progress, Cancel, Retry and Dismiss controls. Uploads show an orange spinner and
progress bar while pending, then a green check and progress bar after success.
Each file's bottom row places its status on the left and actions on the right.
Loading toasts update in place to success or error when their operation settles. Downloads use
the Base UI promise manager; Undo keeps its retry and conflict recovery actions.
Active uploads and failures stay
visible until resolved; a finished batch clears after five seconds or can be
closed manually. Hovering or focusing pauses dismissal. Large batches scroll
inside the toast, and other confirmations cannot hide upload recovery controls.
Each browser has its own upload batch ID; leaving that browser closes its batch
and keeps the existing upload cancellation behavior. Context-bound Undo controls
also close when their browser unmounts; ordinary confirmations can remain in the
host queue across navigation.
Form loading, validation and listing errors remain inline with the affected controls.

The private Drive recovery module in `recovery.tsx` owns Undo, restore attempts,
conflict drafts and their folder lifetime. The browser supplies listing refresh
and optimistic Files updates; views do not manage recovery lifetimes.
Trash filters and the shared Deletion session remain mounted across Files/Trash
switches, with the table hidden while Files is selected. Recovery dialogs remain
available independently of that table. Search, sorting and view changes do not cancel submitted recovery.
Conflicts still offer the destination/name dialog, even after switching to Files,
and failed attempts retain their recovery choices for retry. Unconfirmed bulk
selections clear on view changes; confirmed batches retain the shared Deletion
session behavior.

Changing folders/spaces or leaving Drive closes Undo controls. Submitted writes
may finish on the server, but their late completions cannot refresh the departed
view, create notifications or reopen recovery. Replacing a client within the same
browser preserves recovery: future Undo and restore retries use the latest client,
while each submitted write finishes through its original client. Hosts must still
reset Drive when authenticated identity changes. No storage migration is required;
installed consumers need a separate reviewed source update.

Install the complete `@forge/drive` item when adopting this refactor. The former
private `trash.tsx` is replaced by `recovery.tsx` and can be removed after checking
for host imports. Public Drive props and storage contracts are unchanged.

Dragging files over the upload-enabled table shows an overlay with the translated
`dropActive` instruction and file-size limit. The overlay covers only the drop
area, keeps the table in place and clears on leave, drop, cancellation or loss of
upload availability. Text/link drags and read-only or loading views do not show it.
File drops keep the existing validation, including folder rejection. Upload files
remains the keyboard and touch alternative.

## Table metadata and ordering

Both views use a table with Name, Modified, Size, Owned, and Actions columns.
The directory sorts by all four metadata columns. Within a space, files sort by
name, modification date, or size; Owned is shared by every entry, so it has no
sort button. Headers support keyboard activation and expose `aria-sort`. Narrow
screens scroll within the table to keep every column available.

Every directory row includes an open-folder action that uses `getSpaceHref`,
matching its title link. It remains available for read-only spaces and spaces
without a linked record. Translate `openFolder` through the existing labels prop;
the tooltip and accessible name include the space name.

Linked-record navigation uses icon-only links in the directory's Actions column
and the browser header. Each link's accessible name combines the translated
`openRecord` label with the space name; hosts keep supplying the destination via
`DriveSpace.href`.

Headers stay mounted during loading, empty results and listing errors. Initial
loading and empty/error feedback use a row spanning all five columns. Background
requests retain loaded rows, upload guidance and known controls; actions are
disabled until the request finishes. Guidance space is reserved before permissions
arrive and on read-only views, without displaying upload instructions there.

Spaces, folder contents, trash, restore destinations and the folder tree share a
private listing lifecycle. New reads cancel previous reads and ignore late
responses even when the adapter ignores cancellation. Failed reads retain the last successful rows
or destination options, with mutations and pagination disabled and Retry available.
`FORBIDDEN` and `NOT_FOUND` clear that listing instead. Table reads replace the
snapshot; tree cursor pages append ready folders without repeating existing IDs.
Tree retries keep the failed cursor. A refresh or client replacement restarts the
tree at its first page, replacing retained folders once that read succeeds.
Only accepted successful reads update the timestamp used for trash expiry.
Refreshes do not reset pending optimistic mutations.

Keep the client stable between renders. Changing it triggers a read while retaining
the previous snapshot. Hosts must unmount or key Drive by authenticated identity
when the user changes; replacing the client alone is not a session reset. Space
navigation remounts the scoped browser; folder navigation preserves its expanded
tree branches and loaded pages. URL state remains host-owned.

The private `use-listing.ts` file ships with `@forge/drive`; adopt it with the
updated browser files. `DriveClient`, public props and storage schemas are unchanged.

The host can supply these optional `DriveSpace` fields:

- `owner: { name, image? }`: the project's customer, using a company name when
  available. It is not the uploader, assignee, or signed-in user. Set this in
  `resolveScope` too so embedded and standalone file browsers show the same owner.
- `size`: total file bytes in the space, including nested folders, when known.
- `updatedAt`: an ISO timestamp for the latest change in the space, when known.

Missing metadata displays as a dash. A known empty space can return `size: 0`.
File rows already provide their own `size` and `updatedAt`; folder sizes display a
dash because the entry contract does not contain recursive folder totals. The
showroom computes space totals and latest entry timestamps from its mock files;
production hosts supply these summaries from their own queries.

`listSpaces` and `listEntries` receive an optional `sort: { field, direction }`.
Fields are `name`, `updatedAt`, `size`, and `owner`; directions are `asc` and `desc`.
The default is name ascending. Apply sorting **before pagination**, compare raw
byte counts and timestamps, put missing values last in both directions, and use
name plus a unique ID to break ties. Keep folders before files. Search or sorting
changes reset the UI to the first page; forward `sort` through the host transport.

The storage companion sorts entries in SQL using validated fields. It forwards
normalized sorting to `listScopes`: the host must join customer names and any
space aggregates it supplies, sort the complete accessible result, then apply
its cursor and limit. The companion retains listing metadata while re-resolving
each space; any fields returned by `resolveScope` take precedence, including
fresh capabilities. No database migration is needed for these optional fields.

## Authenticated transport

`DriveClient` is the boundary between the UI and persistence. Implement its required
methods with your framework's authenticated API or server functions. Forward
read `AbortSignal`s to fetch, validate JSON inputs at the API boundary, enforce
CSRF protection for cookie-authenticated writes, and construct a fresh
`storage.client(context)` from the **server's verified session** for each request.
Never accept a client-provided user, permission set, or server method name.
Use an explicit route/operation allowlist. Do not publish maintenance as a
user-accessible operation.

```ts
// Host-only server route (outside registry-managed files).
const context = await requireSession(request);
const input = parseCreateFolderRequest(await request.json());
await storage.client(context).createFolder(input);
return Response.json({ ok: true });
```

A browser adapter for that operation looks like:

```ts
async function createFolder(input: Parameters<DriveClient["createFolder"]>[0]) {
  const response = await fetch("/api/drive/folders", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    const { code } = await response.json();
    throw { code }; // Return only validated DriveError codes from the server.
  }
}
```

Map `DriveError.code` to a suitable HTTP status and return a small JSON error.
Do not send SDK errors, SQL, object keys, credentials, or signed URLs to logs or
notifications. Host callback failures should be logged privately and sanitized.
The browser translates recognized error codes and shows a generic message for
unknown failures. A failed operation remains retryable; names and upload files
stay in memory. Folder/space navigation aborts active transfers and abandons their reservations.
Finalization that has already started can finish; the UI disables cancellation
during that step. Files are not persisted in browser storage. The host controls fetching accessible spaces
and pagination; folder pages use 50 entries and current-folder substring search.

## Object filenames

New uploads use `[asset_name]-[type]-[modifier].[extension]`, omitting the modifier
when none is supplied. Hyphens delimit fields; underscores separate words within
one field. The uploaded stem's first field supplies the asset name, the host's
Drive scope replaces any existing type field, and remaining modifier fields are
retained. For example, `the_corner-logo_mark-white_bg.png` in a project space becomes
`the_corner-project-white_bg.png`. `Annual Report.PDF` becomes
`annual_report-project.pdf`; the `menu-item` scope becomes the type `menu_item`.
Use underscores for words belonging to the same asset name.

Fields use lowercase letters, digits and underscores. The original extension is
retained in lowercase; files with no usable extension use `.bin`. The companion
does not transform bytes or invent modifiers, and removes a supplied `original`
modifier. Existing modifiers describe the uploaded variant, such as `thumbnail`.
Staging and final paths retain the site/plugin prefix and unique space/storage IDs,
with this filename appended inside the storage ID directory. Lifecycle prefixes
remain unchanged. Display names and download filenames remain user-controlled.

Hosts predating storage names must generate an additive migration from the exported
schema before adopting this version. It adds nullable `storage_name`
columns to entries and upload reservations without moving objects. Deploy all
writers and cleanup workers together; older code cannot locate new named objects.
Legacy NULL names retain the existing keys, including pending uploads. Names are
immutable after upload: rename, duplicate and trash/restore preserve their object
paths, and shared bytes are deleted only after their last reference is removed.
Renaming existing bucket objects is a separate verified migration.

## Database and storage setup

Include the exported table definitions and `pluginLocks` in the host Drizzle
schema, then generate, review and apply a project migration, including trash
metadata and indexes. Installing source does **not** create database tables.
Follow the [shared persistence and cutover guide](./persistence.md). The three tables retain spaces, entries, and upload
idempotency records. A composite parent foreign key prevents cross-space parent
relationships; active names are unique within a folder, including its root. Names are
case-sensitive. Do not write these tables directly from application features.

```ts
import { S3Client } from "@aws-sdk/client-s3";

import { createDriveStorage } from "@/components/plugins/drive/server";
// Host-only module. Import this only from server routes and maintenance jobs.
import { db } from "@/intranet/db";

const s3 = new S3Client({
  region: process.env.S3_REGION!,
  // For compatible providers, configure endpoint and forcePathStyle as required.
  endpoint: process.env.S3_ENDPOINT,
  forcePathStyle: Boolean(process.env.S3_ENDPOINT),
  requestChecksumCalculation: "WHEN_REQUIRED",
  responseChecksumValidation: "WHEN_REQUIRED",
  requestHandler: { connectionTimeout: 5000, requestTimeout: 30000 },
  // Credentials from the server's IAM role or normal AWS credential chain.
});
export const storage = createDriveStorage({
  db,
  s3,
  bucket: process.env.DRIVE_BUCKET!,
  keyPrefix: "my-website/drive/", // derive from validated SITE_NAME
  maxFileBytes: 100_000_000,
  resolveScope: async (context: Session, scope, tx) => {
    const entity = await findAccessibleEntity(context, scope, tx ?? db);
    if (!entity) return null; // Deny absent or inaccessible records alike.
    return {
      scope,
      name: entity.name,
      href: entity.href,
      owner: entity.customer
        ? {
            name: entity.customer.companyName || entity.customer.name,
            image: entity.customer.image,
          }
        : undefined,
      capabilities: entity.drivePermissions,
    };
  },
  listScopes: async (context: Session, { search, cursor, limit, sort }) =>
    listAccessibleEntities(context, { search, cursor, limit, sort }),
});
await storage.verifyBucket();
```

The host must supply both callbacks. The service re-resolves access for every
operation and again after acquiring a space lock. Use the optional third argument
to `resolveScope` for database reads under the lock. Listing accessible entities
must return paginated results and omit inaccessible records. All entry IDs and
parents are checked against the authorized space. Capabilities shown in the UI
are descriptive; they never authorize a server operation.

The required prefix is `<SITE_NAME>/drive/`, derived by the host with
`getS3StorageConfig("drive")`. Missing, site-only and unscoped prefixes are rejected.
Menus uses Drive-managed media and therefore shares this storage namespace.

Complete uploads with a client that can commit its own transactions. The
[storage checks](../tests/persistence/drive-uploads.integration.mjs) pause HEAD
and COPY while a separate writer saves. A host transaction around the whole
call would keep the writer busy during both waits. Exercise the host entry point
again when adopting the module. Preserve the conditional PUT and ETag check.

Keep `bucket` and `keyPrefix` stable after the first upload; changing either requires an explicit storage migration.

Use a dedicated **unversioned** bucket with public access blocked, private
objects, and no public website endpoint. Versioning, including suspended
versioning, is rejected because this version's permanent deletion does not
manage object versions. Restrict server IAM access to the configured prefix:
`GetBucketVersioning` on the bucket, and `PutObject`, `GetObject`, `DeleteObject`
on its staging/final prefixes (copy requires read on source and write on target).
The deployment operator separately applies CORS and lifecycle policies. Configure
server-side encryption and retention according to the host's requirements. For
Infomaniak, use its built-in encryption for every file and verify private ACLs as
described in [Storage encryption and access](./plugins.md#storage-encryption-and-access).
Object Lock/retention that prevents deletion is incompatible with this workflow.

Review `server/cors.json`: replace the example origin with your exact website
origins. Allow PUT with Content-Type/If-None-Match and browser-generated
Content-Length; allow GET/HEAD as required. Review `server/lifecycle.json`:
expire **only** `<SITE_NAME>/drive/staging/` objects after one day. Replace the
literal `<SITE_NAME>` placeholder in the JSON with the validated site slug before
applying it; the provider does not expand environment variables. If `keyPrefix` changes,
change this lifecycle prefix too. Never expire the final `<SITE_NAME>/drive/objects/`
prefix. For AWS, apply with `aws s3api put-bucket-cors` and
`put-bucket-lifecycle-configuration` using the respective JSON files; merge
existing rules rather than replacing unrelated policy. Compatible providers may
use an equivalent global CORS configuration. The harness uses MinIO's CORS setting.

## Transfer and recovery semantics

Files default to a maximum of 100,000,000 bytes; `maxFileBytes` can be 1 through
5,000,000,000 for a single PUT/copy workflow. No multipart or resumable upload is
included. The browser runs two transfers concurrently and uses XHR progress.
`transferUpload` can replace the transfer for tests or a host-specific transport;
it receives the reservation, File, AbortSignal, and progress callback.

The internal upload queue owns action eligibility and aggregate batch status.
Its UI snapshots contain names, paths, progress, status, errors and available actions;
files, abort controllers and lifecycle flags remain private. Toasts retain translated
labels, styling and dismissal timing. Adopt `use-uploads.ts` and its upload UI together:
older copied UI may read `upload.file.name`, while current snapshots expose `upload.name`.
The public Drive client and transfer interfaces are unchanged.

Preparation reserves a name and returns a conditional, length-bound presigned
PUT URL valid for at most ten minutes. A reservation expires after fifteen
minutes. Use the **same UUID requestId** and identical input when retrying.
Retries do not extend the reservation. Completed request IDs remain tombstones,
including after file deletion, so a delayed response cannot recreate a file.
An expired/cancelled reservation requires selecting the file again. Names are
metadata; generated UUID keys contain no names or entity paths.

Completion checks permissions, parent state, expiration, exact stored length,
content type, and the configured limit, then copies the staging object with an
ETag condition to its final key. Only then does the database expose the file.
A failed copy or commit leaves a retryable reservation; cancellation/expiry
cleans both keys. Final bytes are immutable once published. Rename only changes
metadata. Download authorization returns a five-minute signed attachment URL,
never a permanent public URL. These URLs are bearer credentials and can remain
usable until expiry even if access is later revoked.

Deletion previews count affected files and folders (including the selected
folder and unfinished reservations). The confirmation token detects changed
contents. The dialog keeps its confirmation and Cancel buttons available while
the preview loads, with progress in a separate status line. Confirming early
waits for that preview before submitting the mutation. Once confirmed, controls
are disabled to prevent duplicate submissions; failures remain retryable from
the same confirmation button. Hosts can translate `trashConfirmation` and
`deleteConfirmation` for the initial description before counts arrive.

Single and bulk deletion share the private `use-deletion.ts` module shipped with
`@forge/drive`. It owns preview counts, tokens, pending preview identity and conflict
invalidation. The host client interface is unchanged. Single-entry retries retain
the preview after ordinary failures; after a conflict, the next confirmation
fetches a fresh preview and submits using its token. Bulk deletion still refreshes
only failed entries and requires confirmation again after preparation. Adopt the
complete Drive item so both callers receive the shared module.

Deletion first commits a deleting subtree, then removes objects and
metadata from leaves upward. Writes into that subtree are blocked. Storage
failures keep cleanup metadata and return `DELETE_PENDING`; explicit retry or
maintenance finishes it. Large trees may need multiple bounded passes. Metadata
and SQL work for marking a subtree scale with that subtree. SQLite write transactions
serialize mutations and storage finalization. Set bounded SDK timeouts. This is intended for ordinary business-file
spaces, not unbounded concurrent ingestion.

## Trash and restoration

The exported Drizzle schema includes trash metadata and
partial indexes for active names. Storage configured without `trash` and adapters
without the optional trash methods keep permanent deletion. `deleteEntry` always
means permanent deletion. Enable trash when configuring the server:

```ts
const storage = createDriveStorage({
  ...hostOptions,
  trash: {}, // 30 days; optionally { retentionDays: 1..365 }
});
```

Forward the optional `listTrash`, `trashEntry` and `restoreEntry` operations through
an explicit authenticated transport allowlist. The browser exposes Trash only
when all three are available. In that browser, confirmed routine deletion calls
`trashEntry`; Trash offers restoration and separately confirmed permanent deletion.
The confirmation toast offers Undo when restore permission is granted. Undo restores
the item to its original location, disables duplicate clicks while pending, and
keeps failures retryable. A location or name conflict offers a Trash action for
choosing a different destination or name; existing files are never overwritten.
Adapters without trash retain their current UI. `listTrash` supports search and cursor
pagination, newest deletion first, and returns roots rather than every descendant.
Its rows include original location, deletion time, expiry and pending purge state.
Grant `capabilities.restore: true` explicitly for recovery; omitted means denied.
Deleting or trashing requires `delete`; changing a restored name also requires
`rename`. All permissions are rechecked on the server under the space lock.

Trashing validates the existing deletion preview token, invokes `canDelete` with
all affected IDs, and rejects unfinished uploads or pending deletion in the
subtree. Use `menuImageDeleteGuard` for Menus hosts: referenced menu images cannot
be trashed. Trashed images cannot be selected, published or read through trusted
file access. Keep other host references subject to the same guard and ready-state
validation.

Each trash group keeps its IDs and immutable object keys. Its root detaches from
the active tree; descendant relationships remain intact. Previously trashed groups
stay independent. Normal listings, search, downloads and trusted reads exclude
trash. Active names can be reused. Previously issued signed URLs and requests
already authorized may remain usable until they expire or finish.

`restoreEntry({ scope, entryId })` restores the original folder and name. If the
folder is missing, trashed or unavailable, or its name has been reused, it returns
`RESTORE_CONFLICT`. The browser then offers an available name and a folder picker,
including nested folders and pagination. Supply `parentId: null` for the space
root, or an authorized folder ID in the same space; omit it for the original
folder. Supply `name` only when changing it. Recovery never overwrites an active
entry, accepts a file/trashed folder as a destination, or crosses spaces. Original
parent IDs are historical references without foreign keys, so their later purge
does not destroy recoverable trash. Restoration is refused after expiry or once
permanent cleanup has started.

Run the existing trusted `maintenance` job regularly. It marks expired groups for
permanent cleanup, then deletes objects and metadata using durable leaf-first
retries. Storage failures leave the group visible as Deletion pending; retry or
another maintenance pass completes it, including after a process restart. Trash
and pending cleanup block `assertSpaceEmpty`, `deleteSpace` and owning-entity
removal. Keep trash enabled until retained groups have been drained. Final objects
stay in the private unversioned bucket; S3 versioning is not required or supported.

## Entity deletion and maintenance

Do not cascade customer deletion into project spaces or assume another plugin's
relationships. Block entity removal while its own Drive space contains files,
folders, trash, reservations, or unfinished deletion. Remove its contents explicitly.
`assertSpaceEmpty(context, scope)` is useful for showing a message, but a separate
check and write is **not** an atomic deletion guard.

When the entity lives in the same SQLite database, use the optional callback
on `deleteSpace` to remove the empty space and entity under the same transaction
and scope lock:

```ts
await storage.deleteSpace(context, { type: "project", id }, async (tx) => {
  // Use this transaction, not an independent pool/transaction.
  await tx.delete(projects).where(eq(projects.id, id));
});
```

The callback runs only for an empty space. New writes waiting on that scope lock
recheck entity existence after the transaction commits. For records in another
service, the host must first revoke writes with a durable entity-deleting state,
then delete contents/space and remove the entity. Ensure `resolveScope` rejects
that state. Never reuse a deleted entity ID for an unrelated record.

Drive records each pending COPY in its SQLite reservation before contacting
storage. If cancellation wins and DELETE fails, maintenance retries at reservation
expiry, even after a restart. It keeps bytes referenced by a live entry or a
duplicate in trash. If COPY never acknowledges completion, the first cleanup
after the 24-hour grace period transfers the physical key to `drive_copy_watch`
and clears the reservation marker in one commit. Until that succeeds, a pending
copy can block `assertSpaceEmpty` and `deleteSpace` with `CONFLICT`. The watch
survives space deletion. Recreating a space assigns a new UUID.

### Upgrading copy recovery

Export `driveCopyWatches` from your host schema. Generate the new table and
its due-date index. Append the [backfill](./drive-copy-watch.sql) to that migration
before deploying. Hosts with custom key layouts must also preserve their
original path components when recording and reconstructing keys.
Every existing cancelled ticket with a known space is included because an
earlier cleanup could erase the pending flag. This includes cancellations which
never reached storage. Active reservations with pending copies continue through
normal expiry. Completed historical tickets with no pending flag and keys whose
ticket or space was already removed cannot be identified as uncertain. Reconcile
those separately against a trusted inventory and backup before deleting anything.
Never infer an orphan from age alone.

### Maintenance cost

Keep the same dedicated unversioned bucket and prefix. No listing permission
or new S3 lifecycle rule is required. Retain the staging expiration rule.
Each unresolved key costs one indexed row indefinitely. A due check reschedules
itself in SQLite before contacting storage. A crash, failed DELETE or absent
object never ends the watch. Each check skips every referenced key, including
trash, and otherwise issues one idempotent DELETE outside the writer. The same
key becomes eligible again after 24 hours. No maximum arrival delay is assumed.

Each run allocates at most `max(1, floor(limit / 4))` slots to the oldest due
keys, within the normal operation budget. With a limit of 100, up to 25 keys
are checked per run. Use a limit of at least two when other cleanup is pending.
A backlog, outage or paused scheduler delays cleanup. Monitor failures and the
oldest due time. A successful pass cannot guarantee a remote copy has finished.

Run bounded maintenance from a trusted host job, for example once per minute:

```ts
const result = await storage.maintenance({ limit: 100 });
if (result.failures) logger.warn("Drive maintenance needs retry", result);
```

Each call attempts at most `limit` watched keys, expired reservations, trash groups marked for purge,
or deleting entries (1–1000). Marking a trash group scales with its subtree; object
cleanup remains bounded and runs from leaves upward.
Repeated runs drain larger backlogs. Monitor failures and schedule another pass;
no hosted worker or automation is installed. Lifecycle expiry is still mandatory:
a previously signed staging URL can be replayed after cancellation or completion
until it expires. Maintenance cannot see a replay that arrives after cleanup.
Upload tombstones intentionally remain until the empty space is explicitly
removed; include them in retention/capacity planning. Back up the database and
final objects together and test restoration.

## Showroom and integration tests

`/en/drive` lists project spaces and a generic workspace example. Project Drive
and the standalone browser share the same in-memory store. **Drive integration**
can hide the embedding; **Fail next upload**, **Interrupt next deletion**, directory
states, and the failure checkbox exercise retries and errors. The team handbook
is read-only. Demo data resets on reload and uses no real storage.

The isolated harness uses a temporary SQLite database and local MinIO on port 19039, development-only credentials, named test volumes, and a dedicated bucket.
It never reads TC environment files, databases, or buckets. Docker and Node 24+
are required. The pinned MinIO image is for local integration testing.

```sh
docker compose -f tests/drive-storage/compose.yaml up -d --wait
pnpm test:storage
# Remove only this harness and its test data when finished:
docker compose -f tests/drive-storage/compose.yaml down --volumes
```

The normal storage test resets **only the harness database and bucket**. Restart
mode verifies a previously written file without resetting data. Browser tests
use `TEST_BASE_URL` and cover the mock showroom; storage tests use real signed
transfers and fault injection. Run `pnpm test`, `pnpm test:browser`, registry
checks, typecheck, combined checks, and the production build for changes.

Public sharing, previews/editors, file moves, version history,
empty-directory uploads, and multipart/resumable transfers are outside this version.
Keep host transport, auth, schema migrations, scheduling, and entity adapters
outside registry-managed paths. Registry updates copy source; inspect the diff,
review migrations, and validate host integrations before deploying an update.

## Optimistic updates

See the [optimistic action contract](./optimistic-actions.md) for immediate UI
changes, rollback, server-confirmed operations and host callback requirements.
The plugin installs its TanStack Query dependency through `@forge/optimistic-action`.

## Sort controls and trash

Bind `sort` and `onSortChange` on `DrivePage` and `DriveBrowser`. The browser accepts a separate `trashOrder` with the same props, plus `trashView` and `onTrashViewChange` for navigation. Forward the sort to `listTrash` to order the full trash by name, original location, deletion date or expiry. Trash starts with the newest deletion first. Spaces, files and trash each remember their own last selection. Choosing a different order starts at the first cursor.

## Optional audio transcripts

The separately installed [Drive transcription connector](./drive-transcription.md)
adds on-demand transcription through the configured Agents provider. It preserves
Drive audio objects and stores linked, versioned text in the host database.
The base Drive plugin does not require Agents or the transcript schema.

`getDownload({ scope, entryId, preview: true })` also supports inline audio for
WebM, Ogg, WAV, MPEG, MP4, AAC and FLAC MIME types (including codec parameters).
These authorized, expiring links retain `private, no-store`; unsupported active
formats such as HTML still cannot be previewed. Ordinary downloads are unchanged.
