# Employee photos and related data

The admin-only employee directory remains documented in [Employee UI](./intranet-auth.md#employee-ui).

## Selecting an employee

Install `@forge/employee-picker` and import `EmployeePickerDialog` from
`@/components/plugins/employees/employee-picker-dialog`. The same file exports
`EmployeePickerPopup` for a custom `Dialog.Root`. Pass `onDismiss` to close it after selection.
`@forge/employees` still re-exports `EmployeePickerDialog`.
Pass authorized `employees`, `selectedEmployee`, a URL-backed `search` value,
`onSearchChange` and `onSelect(id)`. Provide `onClear` when the field is optional.
The picker searches names and email addresses. It shows the current selection, restores focus
on close, and lets the last row scroll above the bottom fade. The panel and rows are opaque. Hosts can supply translated
`labels` and a custom `trigger`. In the showroom, open **Select employee** in the preview controls
on either the directory or an employee profile.

## Optional employee images

`EmployeePhotoField` is an optional field with a compact photo preview and an
outlined **Photo** or **Change photo** button from the shared `@forge/photo-picker` control.
See the [Employees showroom](https://registry.the-corner.swiss/en/employees). Translate these actions through
`labels.choose` and `labels.change`; existing label overrides remain optional.
The deprecated `labels.hint` is accepted for compatibility but is no longer displayed.
The button opens the shared media library. **Upload new** and library selection
both open the crop dialog. It exports WebP before invoking `onUpload(file)`.
A failed upload keeps the crop open for retry or cancellation. The default avatar is 512×512.
Supply `dimensions`, `labels` and `cropLabels` for another use.

On `EmployeeEditPage`, supply `onUploadPhoto(id, file)` and
optional `photoOptions` to enable uploads from the profile avatar. Its upload
icon appears on hover or keyboard focus and stays visible on touchscreens.
To browse existing images, pass `photoOptions.library` with the shared
`AttachmentLibrary` listing and a `readFile(item)` callback that returns the
authorized original as a `File`. Supply `libraryLabels` and `locale` in
`photoOptions` to localize the picker. Uploads also work with no library adapter.
The `onUploadPhoto` callback must validate the bytes and fresh authorization,
persist the photo, and refresh `employee.image`.
Photo changes are immediate and separate from account form submission.

Hosts can compose the field in their Employee tab. Public bios, professional
registers, visibility workflow, storage routes and card/portrait sizes stay in
the site. Employees' basic schema does not require a photograph or install a
public team-profile database.

## Photo storage

The host stores uploaded photo bytes in private S3-compatible storage. SQLite
keeps asset metadata and durable object references, not file bytes or signed URLs.
Use [site/module-scoped keys](https://github.com/the-factory-forge/home/blob/main/docs/contracts.md#object-storage)
and authorize reads on the server before exposing a photo.

Photo uploads follow the same filename convention as Drive and Blogs:
`[asset_name]-employee-[modifier].[extension]`. The cropper preserves the source
asset name; `EmployeePhotoField` passes the rebuilt WebP name to `onUpload`.
Hosts must retain that name when storing the image and derive the extension from
validated bytes. Use `storageFilename(file.name, "employee", extension)` in the
server adapter too, since callers can bypass the picker. The `employees` item
ships this helper. Keep unique asset directories and existing stored keys; names
remain immutable when employee information changes.

Missing or unavailable S3 must reject uploads with a translated error, preserve
the crop, previous photo and other edits, and allow retry or cancellation. Never
fall back to storing new bytes in SQLite. Employee management stays usable
without photo uploads.

When transferring database photos, preserve IDs and URLs, verify destination bytes
before switching reads, and retain originals until recovery is verified. Replaced
or abandoned photos need reference-aware cleanup. Cleanup metadata must survive
account deletion so failed S3 removals can be retried.

## Deletion with several data sources

Pass `deletion: EmployeeDeletionAdapter` to the employee directory/actions.
It replaces both row deletion and bulk deletion, so the ordinary handler cannot
silently skip the review.

1. `preview(employeeIds)` returns an opaque `token` plus groups with unique IDs,
   translated labels, item titles/links/status text, available choices and optional
   eligible replacements. Scope group IDs by employee when reviewing several.
2. The dialog expands affected items and requires an explicit choice per group.
   A choice with `requiresReplacement` also requires a listed replacement.
3. `confirm(employeeIds, token, decisions)` validates and commits the whole action.
   Rejection keeps feedback visible; reloading gets a fresh preview and choices.

Each installed plugin's host adapter supplies its group. Blogs commonly offers
keep signature, reassign and delete; another plugin can supply different choices.
There is no runtime plugin discovery or fixed dependency on Blogs. The showroom
uses Blogs and illustrative Pages groups without claiming a shipped Pages plugin.

The host must recheck fresh admin authorization, prevent self-deletion, include
all affected records, reject stale fingerprints/versions and invalid or deleted
replacements, and atomically process decisions and account/session removal.
Keep articles merely edited by the departing employee separate from authored
articles. Retain public signatures when keeping articles; an explicit reassignment
may update affected publications as well as drafts. Use the existing storage
cleanup lifecycle when deleting articles.

`createEmployeeService({ removeEmployee })` delegates removal to the host's complete
transaction. `service.remove({ id }, decision)` forwards the opaque decision only
after its admin/self checks. Validate it inside the callback. The companion does
not call `api.removeUser` afterward or fall back after failure. Hosts with their
own transactional endpoint can use the UI adapter directly. Block the provider's
native deletion endpoint when it would bypass retention. This is an integration
requirement, not something portable UI can enforce.

Resolve confirmation only after persistence and cache refresh. For bulk deletion,
the supplied adapter must provide all-or-nothing semantics. Its Promise<void>
result cannot describe partial success; processing some accounts and then
rejecting is not supported by this dialog.

## Verification

`tests/employee-collaboration.browser.mjs` exercises linked groups, replacement
validation, failure/retry, bulk choices and invalid-image/crop/upload retry while
retaining the edit form. Server tests cover delegated removal and authorization.
The showroom simulates the host transaction and upload; verify those integrations
against the consumer's own database and object storage before deployment.

## Directory ordering

Bind `EmployeesPage.sort` and `onSortChange` to the host URL, reset the offset and forward `sort` to `createEmployeeService().list`. Each column supports both directions. The default is name ascending. A host directory can implement `listSorted(offset, limit, sort)` to order its authorized query in storage. For older adapters, the service reads the eligible directory before comparing derived fields and taking the requested page.
