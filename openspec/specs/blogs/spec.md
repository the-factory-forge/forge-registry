# Blogs specification

## Purpose

Define how staff manage multilingual articles and categories, what readers can
see, and how the Blogs storage companion preserves drafts, publications and
images. The [Plugins specification](../plugins/spec.md) covers shared editor,
table and storage behavior.

## Requirements

### Requirement: Blogs plugin

`@forge/blogs` SHALL provide article/category administration, language tabs,
Markdown editing/preview and public list/article pages. Its editor SHALL own
editing, saved state, asynchronous completion and unsaved-change protection
independently of the Menu editor, preserving existing page interfaces. Each
language SHALL retain at most one draft and five publications, including live,
with chronological history and detailed comparison.

#### Scenario: Rejecting malformed service requests

- **WHEN** a host passes malformed request data to the server companion
- **THEN** Zod validates the input before its fields reach storage and failures use the plugin's `INVALID` error
- **AND** parsed objects exclude unknown fields while existing authorization and business rules remain enforced
- **AND** optional inputs retain their documented omission semantics

#### Scenario: Editing and publishing translations

- **WHEN** staff edit or publish a blog article
- **THEN** Articles SHALL
  group translations with independent drafts, publications and retained history.
  Complete content, designated author, image references and category assignments
  SHALL be captured for each saved language state; unpublished edits SHALL NOT
  change a public translation. Missing public translations SHALL NOT silently
  fall back to another language.
  `@forge/blogs-storage` SHALL provide `createBlogsStorage` with SQLite and
  private S3 persistence, fresh staff authorization, version checks and idempotent
  mutations. Blogs SHALL remain independent of Customers, Projects and Drive.
  Published, unpublished changes and draft SHALL use success, pending and
  not-started colors in both list and editor.

#### Scenario: Previewing an article or category URL

- **WHEN** staff edit a translation’s slug
- **THEN** its field describes the resulting HTTPS article or category filter URL on the current host in that language
- **AND** activating the hint opens its URL in a new tab. A separate button copies the displayed URL, appears on hover or keyboard focus, and is visible on touch devices.
- **AND** leaving the slug empty uses the record ID, including when publishing an article or creating a category
- **AND** existing category ID filters continue to select the same category

#### Scenario: Opening a published article by ID or slug

- **WHEN** a visitor opens an article UUID or a published slug in a specific language
- **THEN** Blogs uses the public identifier resolver shared with Products and shows the current publication for that language
- **AND** an ID link redirects to the publication’s slug when present, preserving the locale, query and fragment
- **AND** a missing translation or a draft the reader cannot access returns 404
- **AND** existing UUID-shaped slugs keep their exact links and new article slugs reserve UUIDs

#### Scenario: Reading unpublished articles on blog pages

- **WHEN** a signed-in reader has Blogs read access to an unpublished article translation
- **THEN** its saved draft appears on the blog listing and detail page at 80% opacity with a translated Draft badge
- **AND** search, category counts, pagination and direct links include only posts visible to the reader
- **AND** a translation with a live publication shows that snapshot even when it has newer draft edits

#### Scenario: Opening an article before its data arrives

- **WHEN** a host renders the editor with a pending article
- **THEN** Back remains available, the title has a skeleton and a gray status badge on the right shows translated loading text and a spinner that respects reduced motion
- **AND** the first card displays disabled title, slug and summary controls until the article loads, then displays the article values with the editor’s normal permissions

#### Scenario: Reading a blog status

- **WHEN** a blog translation is published, has unpublished changes, or is a draft
- **THEN** its editor and list badge use the same green, orange, or gray status pair respectively
- **AND** its translated status remains available as text without relying on color alone

#### Scenario: Submitting public blog search

- **WHEN** a visitor types in or clears the public blog search
- **THEN** Public search SHALL submit after typing pauses without a separate Search button.
  Clearing the field SHALL refresh results. Search SHALL preserve the selected
  category, reset pagination and retain immediate Enter submission through the
  existing GET form.

#### Scenario: Searching public articles

- **WHEN** a visitor finishes typing or clears the search field
- **THEN** the listing updates automatically for that query and the selected category
- **AND** Enter submits immediately without a duplicate delayed submission
- **AND** unfinished text composition does not submit a search

#### Scenario: Editing a published translation

- **WHEN** staff save a new draft for a published language
- **THEN** its status becomes unpublished changes
- **AND** the public page retains its previous publication until staff publish again

#### Scenario: Editing two languages together

- **WHEN** staff pin the active language during post creation or editing
- **THEN** another language opens beside it and unpinning restores the original tab and focus
- **AND** creating a post stores all supplied titles in a single operation
- **AND** saving or publishing one language preserves the other draft and its stale-write protection
- **AND** leaving the editor resolves each unsaved language before navigating

#### Scenario: Choosing whether to save a draft or publish

- **WHEN** staff with publication permission save with As draft checked
- **THEN** the editor action is labeled Save and saves only the selected language's draft
- **AND** As draft starts unchecked, so the same action is labeled Publish and saves and publishes that language with the existing publication checks and image review
- **AND** a failed publication leaves any successfully saved draft available for retry
- **AND** the editor status switch controls whether the saved translation is live

#### Scenario: Scrolling the editor history

- **WHEN** staff scroll an article with history open on desktop
- **THEN** the history panel sticks below the host header offset
- **AND** long timelines scroll inside the panel while its heading and the History toggle remain visible
- **AND** narrow layouts retain the controls and expanded history in normal page flow

#### Scenario: Opening and closing History

- **GIVEN** History defaults closed at every viewport width and remembers the user’s choice across articles and languages
- **WHEN** staff open it through its toggle or restore a view with History open
- **THEN** the shared content sidebar toggle shows its history icon and translated History label with a filled primary treatment and exposes `aria-expanded="true"`
- **AND** it aligns above the panel’s right edge while editing or reviewing a version
- **AND** closing through the toggle or selecting a version on mobile restores the icon-only outline button with its translated tooltip and `aria-expanded="false"`

#### Scenario: Restoring the blog editor view from its URL

- **WHEN** a host binds the editor view to its URL and staff open, reload or traverse a deep link
- **THEN** the editor restores the article language, History visibility, selected retained snapshot and comparison mode
- **AND** a fresh visit without explicit History visibility restores the saved choice, defaulting to closed
- **AND** the default language, closed panel, editable draft and read mode are omitted from the URL
- **AND** a language switch resets the snapshot and comparison while keeping History visibility
- **AND** browser history changes that switch language or enter a different snapshot retain draft navigation protection
- **AND** hosts can keep the existing uncontrolled editor behavior by omitting the view binding

#### Scenario: Computing a draft save

- **WHEN** a storage or showroom adapter saves a blog draft
- **THEN** one pure model operation validates content and computes the article, retained history snapshot and removed history IDs together
- **AND** unchanged content and settings preserve the prior article version, editor and history
- **AND** the operation leaves its caller-owned inputs unchanged
- **AND** the storage adapter retains authorization, locking and atomic persistence of the article, history, projections and retry result

#### Scenario: Keeping an editor draft safe during navigation and refresh

- **WHEN** staff leave an unsaved draft for another language or history version
- **THEN** the editor offers save, discard and a top-right close control that retains the draft; a failed save retains the draft and pending navigation
- **AND** retrying unchanged input retains its request ID and navigation continues only after a successful save
- **AND** explicit article refresh adopts the latest version while retaining dirty content, settings and history origin
- **AND** obsolete history responses cannot replace the current client's headers or selected version
- **AND** clients without history retain direct publication through the existing client interface

#### Scenario: Canceling edits in the blog editor

- **WHEN** staff with edit access change the working draft
- **THEN** a cancel button appears in the editor footer and is disabled while an editor operation is pending
- **AND** activating it restores the saved content and settings in the current language, clears the unsaved state, and keeps staff in the editor without saving

#### Scenario: An obsolete Blog editor operation finishes

- **WHEN** a save, refresh, publication, history operation, upload or deletion finishes after its article/language editor or category editor has been replaced, unmounted or given a replacement client
- **THEN** the old completion does not update editor state, produce success/error feedback, invoke host callbacks or resume navigation
- **AND** obsolete publication plans cannot open confirmations or start publication
- **AND** already-submitted server writes may finish without affecting the replacement editor
- **AND** an obsolete attempt cannot clear a newer attempt's pending state or retry identity

#### Scenario: Replacing only the Blog editor client

- **WHEN** the host supplies a different client for the same article/language or category
- **THEN** unsaved inputs remain intact while obsolete pending state, feedback and confirmations are cleared
- **AND** subsequent attempts use the replacement client and a fresh retry identity, even when a prior client object is later reused
- **AND** unchanged retries within the same client retain their request ID and existing version checks
- **AND** current successful saves and confirmed deletions retain their normal host callbacks and navigation

#### Scenario: Browser history leaves an unsaved blog draft

- **WHEN** a host router blocks Back or Forward away from a dirty blog editor
- **THEN** the dialog offers Save draft, Discard changes and a top-right close control
- **AND** closing the dialog preserves the current language, URL and draft; discard leaves without saving
- **AND** save persists the current language and shared settings before leaving; invalid fields cancel navigation and failures retain the draft for retry
- **AND** pending operations reject new route changes, and replaced editors cannot resume an earlier save's navigation
- **AND** clean navigation and confirmed deletion return normally, without synthetic history entries
- **AND** document exits use the native browser warning while dirty or pending, without repeating it after confirmed Save or Discard

#### Scenario: Browser history leaves an unsaved blog category

- **WHEN** a host router blocks Back or Forward away from an edited or new category
- **THEN** the category editor offers Save category, Discard changes and a top-right close control
- **AND** closing the dialog retains all translations, slugs and parent selection; Discard resumes the original transition without saving
- **AND** Save persists before resuming the transition, while errors retain the draft and dialog for retry
- **AND** pending saves reject new route changes, and native unload warns while dirty or pending

### Requirement: Blog content and image persistence

`@forge/blogs-storage` SHALL keep current Markdown and metadata in SQLite
article documents, retained snapshots in separate indexed rows, and image bytes
in private S3. Saves SHALL atomically update content, version, retention,
projections and retry results. Text-only operations SHALL NOT contact S3.
Publication SHALL verify served images, allowing confirmed historical-image
omission under the recovery contract.

#### Scenario: Saving while object storage is unavailable

- **WHEN** an authorized editor saves or publishes an article without images while S3 is unavailable
- **THEN** Markdown and metadata persist together in SQLite
- **AND** a database failure leaves the previous draft and publication intact
- **AND** the operation creates no Markdown object or object-ledger entry

### Requirement: Blog editor photo selection

The thumbnail and banner fields SHALL open the library directly using Photo on
an empty field or Change when an image is present. The library SHALL offer existing
images and permitted new uploads. The attachment SHALL show the current
image, upload state and recoverable failure. Above the image it SHALL show the
filename, file size and the date the image was added to the article’s library
when that metadata is available. Its borderless caption SHALL let editors change
the alternative text for the current language inline. An empty caption SHALL
show the translated Alternative text placeholder and keep the alternative text
empty. Removing a cover clears its article reference.

#### Scenario: Selecting a source

- **WHEN** an editor chooses an existing image, the editor SHALL associate it without cropping.
- **WHEN** an editor uploads a new cover, the configured crop precedes upload and a failed replacement preserves the previous selection.
- **WHEN** the editor has upload permission, the first library item starts a new cover upload. Dragging a file over the cover field or library dialog shows an Upload new overlay, and dropping it follows the same upload and selection flow.

#### Scenario: Previewing the current cover

- **WHEN** a viewer activates the thumbnail or banner image
- **THEN** a lightbox displays the full image and Escape returns focus to its preview
- **AND** the viewer can preview a read-only cover

#### Scenario: Downloading a cover image

- **WHEN** a thumbnail or banner has a usable image URL in the editable form
- **THEN** the download button beside Change saves that field’s image through its authorized URL with its filename
- **AND** a failed request reports an error and leaves the image available for retry

#### Scenario: Switching library views

- **WHEN** an editor opens the cover library
- **THEN** it starts in Gallery view with selectable cards and image previews where available.
- **AND** unavailable previews retain a selectable filename and fallback icon.
- **AND** switching between Gallery and List preserves the folder, search results, page and selection.

#### Scenario: Inserting a library image into Markdown

- **WHEN** an editor chooses **Insert image** in the Markdown toolbar
- **THEN** the shared library lists available images and offers new inline uploads when permitted
- **AND** choosing an image inserts its article asset reference at the cursor, with selected text as alternative text
- **AND** canceling, a failed attachment or a late result from an obsolete editor session leaves the Markdown intact

#### Scenario: Dropping an image onto Markdown

- **WHEN** an editor with upload permission drags a file over the Markdown panel
- **THEN** the panel shows the shared upload overlay
- **AND** dropping an image uses the inline upload flow and appends the asset reference to the draft as a new block, regardless of the cursor position
- **AND** a rejected or failed upload leaves the Markdown intact

#### Scenario: Selecting from Drive

- **WHEN** the host installs Blogs–Drive, the picker opens in the configured media space’s `blogs` folder and new covers are uploaded there.
- **THEN** the editor can navigate to parent folders and the Drive directory and search images in every space they may download from.
- **AND** published covers resolve through the Blogs publication check. Trashing or deleting a file or its parent folder is blocked while a draft, current publication or retained history entry references it.

### Requirement: Optional blog image storage

Blogs SHALL remain usable with SQLite when the host has no S3 client or bucket.

#### Scenario: Using Blogs without object storage

- **WHEN** a host runs Blogs without a configured S3 client or bucket
- **THEN** Text creation, reading, editing, category management and publication without images
  SHALL remain available. An authorized image upload without image storage SHALL fail
  with `STORAGE_NOT_CONFIGURED` before reserving or writing an object. The editor SHALL
  show the translated error through the shared action toast and preserve unsaved text.
  Hosts SHALL retain server authorization and an explicit site/plugin key prefix.
  Image reads, image publication and cleanup SHALL NOT issue unconfigured object requests.

#### Scenario: Editing locally without a bucket

- **WHEN** an authorized editor creates, saves and publishes an article without images and no S3 bucket is configured
- **THEN** its text and publication persist in SQLite without S3 requests
- **AND** article access does not depend on object storage setup

#### Scenario: Attempting an upload without image storage

- **WHEN** an authorized editor selects an image while the S3 client or bucket is missing
- **THEN** an error toast explains that image storage is not configured
- **AND** unsaved article text remains intact and no object-ledger row is created
- **AND** unauthorized callers still receive an authorization error

### Requirement: Blog image lifecycle and transfer

Image cleanup SHALL preserve images referenced by current drafts, publications
or retained history across all languages and reprises. Article deletion SHALL
remove public visibility immediately and leave image cleanup retryable after
the grace period. Hosts transferring database image bytes to S3 SHALL preserve
article documents and image IDs, verify uploaded bytes before cutover and retain
the original data until recovery is verified.

#### Scenario: Transferring database images

- **WHEN** a host adopts the companion from a custom database image adapter
- **THEN** the transfer preserves drafts, publications, translations, image IDs and public URLs
- **AND** failed image verification prevents committing the data transfer
- **AND** retries do not overwrite different bytes or resurrect subsequently deleted articles

#### Scenario: An image survives only in history

- **WHEN** an image is absent from current drafts and live publications but referenced by a retained version
- **THEN** maintenance preserves its bytes and reference metadata
- **AND** removing that version makes the image eligible only after every remaining reference and the grace period have been checked

### Requirement: Blog publication toggles

Publication badges SHALL preserve authorization, validation, version checks and
idempotency. Editor badges SHALL toggle the selected language; table badges SHALL
require `onSetPublished`. Historical returns SHALL require version-bound
confirmation. Pending or unsaved changes SHALL block toggling; failures SHALL
restore the prior status and show an error.

#### Scenario: Toggling a live translation

- **WHEN** staff activate a publication switch that is on
- **THEN** only that translation is unpublished immediately, preserving its draft
- **AND** the editor labels a saved draft Draft even while the switch is on
- **AND** turning the switch back on publishes the saved revision if valid, after historical-return confirmation when required
- **AND** the editor’s Publish action can publish revisions without unpublishing first
- **AND** table badges remain read-only without the host's `onSetPublished` callback

#### Scenario: Opening the live version's History menu

- **WHEN** staff open the live version's actions menu
- **THEN** Compare is disabled because that version is the comparison baseline
- **AND** Unpublish is available to staff with publication permission when no changes are pending or unsaved
- **AND** unpublishing uses the existing editor operation, preserving the saved draft and retained history

#### Scenario: A badge would discard later publications

- **WHEN** a history-enabled publication badge targets a draft resumed from an earlier publication
- **THEN** it names the versions to discard and awaits explicit confirmation
- **AND** canceling preserves the live publication and every retained state
- **AND** a direct request without required historical-return confirmation fails with `HISTORY_CONFIRMATION_REQUIRED` without mutation

### Requirement: Blog administration table

The administrative article table SHALL show the requested language's current
draft category names, falling back to an available category translation. Long
titles, category lists and staff names SHALL truncate to one line while retaining
the full text for assistive technology. Language badges and action buttons SHALL
remain on one line and accessible as the table scrolls horizontally.
Existing list adapters MAY omit category names until they refresh their source or data mapping.

#### Scenario: Scanning article categories

- **WHEN** staff view the article table
- **THEN** each article shows the requested language's current draft category assignments
- **AND** long text does not push the row actions out of the table

#### Scenario: Updating a custom list adapter

- **WHEN** an existing adapter supplies list items without category names
- **THEN** the table remains usable and shows an empty category indicator
- **AND** the host can supply names without a database migration

### Requirement: Separate blog authorship

Blogs SHALL separate authors from editors, defaulting authorship to the creator.
Public credit SHALL use the publication's author, falling back to its editor only
for unattributed legacy publications. Assignment SHALL use trusted server names.
Captured language signatures SHALL remain separate from article-wide management
authority. Optional host adapters SHALL resolve current names and retain trusted
signatures when deleting accounts.

#### Scenario: Author changes their account name

- **WHEN** an author renames their account and the host supplies current-name resolution
- **THEN** admin and public reads show the current account name across published languages
- **AND** a distinct public employee profile name does not replace it
- **AND** published text, revision, publication date and last editor remain unchanged without a draft save or republication
- **AND** clients without the optional resolver continue displaying stored signatures
- **AND** the host invalidates affected admin and public caches

#### Scenario: Keeping a departing author's articles

- **WHEN** an administrator keeps articles while removing their author's account
- **THEN** the host snapshots the last trusted name in the same authorized transaction as account removal and invalidates affected caches
- **AND** that name remains readable after deletion
- **AND** current and retained history signatures are updated without changing content versions, publication dates or saving actors
- **AND** a failed deletion transaction does not partially update signatures

### Requirement: Reviewed legacy blog attribution

Older documents without an explicit author SHALL remain readable with their recorded
attribution and editable as drafts. Publication SHALL fail until an administrator
explicitly selects and saves an eligible author. Saving other fields SHALL NOT
confirm the last editor as author or grant that editor ownership. Hosts SHALL NOT
claim to recover an unknown historical author from editing history.

#### Scenario: Republishing an older article

- **WHEN** an administrator publishes a document without a confirmed author
- **THEN** the server rejects publication and the UI requests explicit author selection
- **AND** its existing public version stays unchanged
- **WHEN** the administrator selects and saves an eligible author
- **THEN** that author or an administrator can publish the reviewed draft

### Requirement: Collaborative blog permissions

The shared policy SHALL let active staff read articles and save drafts. Only the
current author or administrator SHALL publish, unpublish, delete or reassign.
Active staff SHALL manage the shared categories. Confirmation of unknown legacy
authorship SHALL require an administrator. Hosts SHALL derive eligible actors and current stored authors
on the server, repeating authorization inside the write transaction. Per-article
controls and bulk selection SHALL honor these capabilities.

#### Scenario: A colleague corrects another author's article

- **WHEN** a colleague saves a correction
- **THEN** the draft records the colleague as last editor without changing the author
- **AND** publication or author takeover is rejected unless the actor is the author or an administrator

### Requirement: Optimized blog cover images

Blog cover uploads SHALL use the shared crop dialog to prepare optimized WebP
bytes by default. Hosts MAY override output dimensions or explicitly disable
cover cropping. Inline Markdown images SHALL retain their existing proportions.
Invalid images and failed uploads SHALL preserve other edits and allow retry or
cancellation.

#### Scenario: Confirming or canceling a cover crop

- **WHEN** an editor selects a new cover image
- **THEN** the configured crop is confirmed before upload begins
- **AND** canceling preserves the previous image

#### Scenario: Blog cover upload fails

- **WHEN** image decoding or the host upload fails
- **THEN** accessible feedback supports retry or cancellation
- **AND** unrelated form values remain intact

### Requirement: Complete localized blog history

Each article language SHALL retain complete saved states containing title, slug,
summary, Markdown, designated author, thumbnail and banner references, their
alternative text, inline image references and category assignments. Version
identity, save time and saving actor SHALL be recorded separately from the
designated author. Retained states SHALL preserve their captured content; trusted
account-name resolution and departure-signature retention SHALL remain supported.

#### Scenario: Returning to a complete French state

- **WHEN** an authorized user resumes an earlier French state
- **THEN** its content, signature, illustrations and category assignments are available together
- **AND** German drafts, retained states and public content remain unchanged
- **AND** the global category taxonomy is not rolled back or recreated
- **AND** a category that no longer satisfies publication validation must be corrected before publication

#### Scenario: A colleague saved the selected version

- **WHEN** Bob saved a state whose designated author is Alice
- **THEN** the history identifies Bob as its editor and Alice as its signature
- **AND** restoring it does not credit Bob or the publisher automatically
- **AND** current account-name resolution and trusted signatures after account deletion still apply
- **AND** unknown legacy authorship still requires explicit administrator review

### Requirement: Stable blog version identity

Changed saves SHALL replace the saved draft. Unchanged saves and publication
SHALL NOT duplicate content versions. Drafts SHALL use a translated label without
a version number. Only publishing a new draft SHALL assign the next number from
the existing publication counter. Publication numbers SHALL stay stable and
increase per language; deletion or pruning SHALL NOT reuse them. Unsaved edits
SHALL remain distinguishable from saved versions.

#### Scenario: Saving and publishing one edit

- **WHEN** an editor saves changed text, author or other captured inputs
- **THEN** one new saved version is recorded
- **AND** repeating an unchanged save or retrying the same request creates no additional version
- **AND** publishing that state preserves its snapshot identity and assigns the next publication number
- **AND** changing only an account's current name does not create a content version

#### Scenario: Saving after a historical return

- **WHEN** v40 was the latest allocated publication and an earlier publication is resumed or a retained state is removed
- **THEN** subsequent changed saves remain labeled Draft and the next new publication is v41
- **AND** deleting a draft or republishing an unchanged existing publication does not consume or reset publication numbers
- **AND** optimistic concurrency versions and internal snapshot allocations remain independent of visible publication numbers

#### Scenario: Saving resumed content without another edit

- **WHEN** staff resume a publication whose captured inputs differ from the current working state and save it without further edits
- **THEN** a distinct current draft is saved even though its inputs match the historical source
- **AND** the source publication retains its original identity and content
- **AND** publishing preserves the new draft identity rather than moving the source publication into the live position

### Requirement: Independent blog history limits

Each article language SHALL retain at most five publications, including its live
publication, and one saved draft. Changed saves SHALL replace the previous draft.
Successful publication SHALL promote the current saved draft without duplication
and clear the pending draft. Only exceeding the publication limit SHALL prune the
oldest publication. Unpublishing SHALL preserve retained history without allocating
a content version. Languages SHALL retain independent limits.

#### Scenario: Saving a ninth draft

- **WHEN** staff continue editing and perform a ninth changed save in the selected language
- **THEN** only the latest saved draft remains, without a replacement warning for ordinary continuation
- **AND** publications are preserved and unchanged saves or retries create no duplicate entry

#### Scenario: Publishing a sixth publication

- **WHEN** publishing the current saved draft would retain six publications
- **THEN** publishing automatically removes the oldest publication without a retention confirmation
- **AND** success leaves five publications, makes the promoted draft live and removes its separate draft entry
- **AND** a stale request or failure preserves the previous live state, draft and publications

#### Scenario: A history contains fewer than six entries

- **WHEN** a language has fewer than five publications or no pending saved draft
- **THEN** only existing states appear, without placeholder versions or duplicate live/draft entries
- **AND** another language's states and limits remain unchanged

### Requirement: Confirmed atomic blog history publication

Publication SHALL atomically promote the current saved draft, preserve its
identity and retain publications up to the five-publication limit. Historical
content SHALL first be resumed as a draft. All clients SHALL prune excess
publications automatically. Deletion, draft replacement and missing-image omission
SHALL require confirmation. Plans SHALL be server-derived and version-bound.
Authorization, validation, concurrency, image recovery and idempotency SHALL remain enforced.

#### Scenario: Reworking v18 before publication

- **WHEN** an authorized user resumes v18 while v22, v26, v36 and live v37 are retained
- **THEN** the resumed content becomes the working draft while v37 stays live
- **AND** saving preserves all five publications and replaces only the previous draft after the required confirmation
- **WHEN** the user publishes the saved draft
- **THEN** it becomes a new live publication and v18 is removed only because it is the oldest of six publications
- **AND** v22, v26, v36 and v37 remain retained, with no additional deletion caused by the source's age

#### Scenario: Publishing from the draft's History menu

- **WHEN** staff with publication permission open the current saved draft's actions menu with no unsaved changes
- **THEN** Publish appears first and uses the same version-bound plan and missing-image confirmation as the editor
- **AND** unsaved working drafts and staff without publication permission do not offer this action

#### Scenario: Publishing the newest saved version when nothing is live

- **WHEN** staff with publication permission open the first History row's menu and that row is the current saved version with no live publication or unsaved changes
- **THEN** Publish appears first and uses the same version-bound plan, including when the current saved version is a previously unpublished publication
- **AND** older publications still require resuming and saving as a draft before publication

#### Scenario: A stale or failed confirmation

- **WHEN** article state changes after a missing-image plan was displayed, or authorization, validation, image checking or persistence fails
- **THEN** the prior live content, saved draft and retained history remain intact
- **AND** the UI preserves selected content and unsaved input for correction or retry
- **AND** a stale article version or plan token returns `CONFLICT` and requires a fresh plan and confirmation
- **AND** replaying a successful request does not repeat deletion or allocate another version

#### Scenario: A historical publication is submitted directly

- **WHEN** a caller attempts to activate a historical publication in place without first saving it as the current draft
- **THEN** the request is rejected without changing live content or retained states
- **AND** editor, table and transport entrypoints cannot bypass the draft-first workflow

### Requirement: Confirmed single blog draft resumption

Resuming a retained publication SHALL prepare its complete content in the single
draft without changing live content. Replacing an existing draft SHALL require
explicit confirmation naming the loss. Cancellation SHALL preserve the draft.
Reading history SHALL remain read-only. Unsaved-change, failure and concurrency
protections SHALL continue to apply.

#### Scenario: Continuing the current draft

- **WHEN** v3 is live and staff continue editing and saving the draft derived from v3
- **THEN** the latest saved content replaces that draft without a replacement warning
- **AND** v3 remains live until publication succeeds

#### Scenario: Resuming v1 while a draft from v3 exists

- **WHEN** v3 is live, a draft derived from v3 exists, and staff only inspect v1
- **THEN** no draft is replaced and the existing unsaved-change guard still protects departure from dirty work
- **WHEN** staff choose to resume v1
- **THEN** confirmation states that the current draft and its changes will be replaced
- **AND** cancel retains the current saved and unsaved work
- **AND** confirming prepares v1 as the sole working draft while v3 stays live
- **AND** the prior saved draft is replaced atomically only when the resumed content is successfully saved
- **AND** failed saves retain the prior saved draft and the resumed local input for retry

#### Scenario: Resuming with no pending draft

- **WHEN** v3 is live and staff resume either v2 or v1 with no pending draft or unsaved work
- **THEN** the selected version becomes the working draft without a false loss warning
- **AND** v3 is not moved into the draft and publications remain unchanged until Publish succeeds
- **AND** republication requires a distinct saved draft, even when the source content was not edited

#### Scenario: Another editor changes the draft after confirmation

- **WHEN** another editor saves after replacement was confirmed but before the resumed draft is saved
- **THEN** the stale save returns `CONFLICT` without overwriting that newer draft
- **AND** staff must review the refreshed state and reconfirm replacement before retrying historical resumption

### Requirement: Simplified blog history showroom

The Blogs showroom SHALL demonstrate the one-draft, five-publication workflow with
localized examples and controls matching the shipped model. Existing permission,
transport, concurrency, missing-image and failure simulations SHALL remain usable.
It SHALL demonstrate the actual comparator rather than the mockup's simplified
text display.

#### Scenario: Loading the history example

- **WHEN** a reviewer loads the history example for the open article
- **THEN** English and French each receive five publications and one draft with their own content
- **AND** the live publication counts among the five and no parallel reprise branches appear
- **AND** unrelated articles remain unchanged and no obsolete eight-draft or multi-reprise help remains

#### Scenario: Exercising replacement and preserved controls

- **WHEN** a reviewer resumes an older version while the example has a draft
- **THEN** confirmation supports cancellation and successful continuation
- **AND** repeated ordinary draft saves do not request replacement confirmation
- **AND** History transport, concurrent-correction, missing-illustration, permission and failure controls continue to exercise their intended behavior
- **AND** detailed comparison remains available for selected versions and unsaved draft content
- **AND** settings retain their existing responsive visibility, keyboard behavior and values when collapsed

#### Scenario: Choosing the Blogs interface language

- **WHEN** a reviewer opens Blogs in French, German or Italian
- **THEN** the showroom supplies complete translated plugin labels for fields, statuses, history, actions, errors, confirmations and the image-crop dialog
- **AND** English continues to use the plugin’s default labels
- **AND** admin navigation retains the interface locale even when the article’s selected translation is English or French
- **AND** changing the interface language does not create, publish or silently translate article content

### Requirement: Authorized blog history management

Active staff SHALL be able to inspect history. Only the current designated author
or an administrator SHALL resume historical states for republication or delete
history. Authorization SHALL use the current article before restoration, not the
selected historical author. Ordinary collaborative draft editing and explicit
author reassignment SHALL retain their existing policy.

#### Scenario: A historical author attempts to take control

- **WHEN** a caller owns the selected old signature but lacks current management rights
- **THEN** direct historical resumption and deletion requests are rejected
- **AND** selecting the old version does not change ownership

#### Scenario: Managing a signature and deleting a version

- **WHEN** the current author or an administrator resumes a state
- **THEN** the resumed draft retains its designated author and the existing author selector remains available
- **AND** an explicit saved reassignment changes current management rights under the existing article-wide authorship policy
- **AND** other languages' saved signatures and live publications remain unchanged
- **WHEN** an authorized user confirms deletion of a non-live retained version
- **THEN** only that version is removed, without renumbering or changing live content
- **AND** the live publication cannot be individually deleted from history
- **AND** deleting the sole saved draft returns to the live state, or an empty unsaved state if nothing is live, without resetting allocation counters or creating another saved draft

### Requirement: Blog history inspection and comparison

The editor SHALL provide chronological history in a right-side panel and
read-only inspection. A bounded unified diff against the live language publication
SHALL show context once and emphasize changed words in subtle removed/added rows.
Expensive inputs SHALL fall back to complete removed/added text. Missing live
content SHALL have an explicit comparison empty state.

#### Scenario: Reading the history list

- **WHEN** staff open the history panel
- **THEN** one chronological list shows publication numbers, a translated unnumbered draft, authors, times, states and separate publication/draft counts
- **AND** no reprise lanes appear
- **AND** selecting the current publication shows the editor, including when returning from an older version
- **AND** when a separate saved draft exists, selecting the live publication opens its read-only preview

#### Scenario: Comparing a small text change

- **WHEN** only one word changes inside a paragraph
- **THEN** unchanged words retain subdued emphasis and the changed words have stronger removed/added backgrounds
- **AND** a pure insertion does not invent a removal or duplicate an unchanged prefix
- **AND** changed captured fields are distinguishable without relying only on color
- **AND** Markdown and diff text cannot execute supplied markup or scripts

#### Scenario: Switching reading and comparison

- **WHEN** staff inspect a saved state or compare their current draft
- **THEN** selecting a saved history row opens its read preview, or the editor when the row represents the current publication
- **AND** the row's Compare action opens the comparison against the live publication
- **AND** the Compare toggle in a historical publication's footer switches between preview and comparison without changing the selected version
- **AND** the toggle appears immediately before Resume as draft when that action is available
- **AND** the accessible comparison heading names both endpoints, such as v22 (live) to Draft, including the translated unsaved-draft distinction
- **AND** switching views through the history panel preserves working content
- **AND** title, slug, summary, author, categories and image differences remain included, with an explanation that unchanged fields are hidden

#### Scenario: Inspecting on a narrow screen

- **WHEN** a user opens history on mobile or uses the keyboard in either theme
- **THEN** selection, comparison, version labels and permitted actions remain usable without horizontal overflow
- **AND** leaving dirty work requests an explicit save or discard decision
- **AND** historical inspection does not mutate article content, attribution or permissions

#### Scenario: Comparing a working draft and captured fields

- **WHEN** staff choose Compare from the actions menu of a saved version or unsaved draft
- **THEN** the reference remains the live publication in the selected language
- **AND** the existing paragraph/word diff, whitespace handling and bounded fallback remain available
- **AND** comparison covers title, slug, summary, signature, thumbnail, banner, their alternative text, categories and Markdown
- **AND** changed metadata uses separate removed/added rows with the same semantic colors as Markdown changes, minus/plus markers and accessible removed/added descriptions
- **AND** each displayed field and the Markdown block has a visible label identifying what is compared, with the Markdown heading also naming its accessible section
- **AND** before/after images, loading and retry feedback, read previews and return to draft remain available
- **AND** comparison does not overwrite or save the working draft

### Requirement: Blog history image recovery

A missing optional historical illustration SHALL NOT prevent publication of
otherwise valid text after explicit confirmation. Preview SHALL show a missing
image placeholder; the public view SHALL omit the unavailable illustration or
leave its image area empty. Recovery SHALL preserve original historical references
and asset ownership checks. Transient provider failures SHALL remain retryable.

#### Scenario: Publishing without a lost illustration

- **WHEN** a selected historical image is confirmed missing and the user confirms publication without it
- **THEN** valid text is published without a broken public image
- **AND** the historical source keeps its original image reference
- **AND** the user can instead replace, reimport or remove the illustration in a draft
- **AND** publication does not copy S3 objects or invent replacement bytes

#### Scenario: An image cannot be verified temporarily

- **WHEN** image verification times out or storage access fails without establishing absence
- **THEN** feedback distinguishes the failure from a confirmed missing image and permits retry
- **AND** failed verification does not discard content, history or references
- **AND** inaccessible or foreign image identifiers do not bypass article ownership or authorization

### Requirement: Private and compatible blog history adoption

History and history-only images SHALL require fresh article read permission.
Public responses SHALL expose only effective live content. Article lists SHALL
exclude history bodies; history lists SHALL return bounded summaries and fetch
selected bodies on demand. Retry acknowledgements SHALL remain small.
`BlogsClient.history` SHALL be optional. Hosts SHALL own validated transport,
session checks, cache invalidation and coordinated migration.

#### Scenario: Requesting archived content publicly

- **WHEN** an unauthenticated visitor requests a historical body, its metadata or a history-only image
- **THEN** it is not disclosed through public endpoints or caches
- **AND** an authorized staff reader can inspect it without making it public

#### Scenario: Adopting existing articles

- **WHEN** a host explicitly migrates existing blog data for history support
- **THEN** it generates additive migrations from the exported Drizzle schema and stops incompatible writers
- **AND** `backfillHistory` followed by `backfillBlogProjections` runs in the reviewed migration transaction
- **AND** current drafts and live publications become retained initial states without invented older versions
- **AND** content, saved signatures, image IDs, URLs and publication metadata are preserved
- **AND** repeating migration creates no duplicate versions
- **AND** identical current draft/publication inputs share one initial history identity
- **AND** existing clients remain usable for ordinary publication without history controls, while the server rejects direct activation of a historical publication
- **AND** history-enabled hosts wire authorized `list`, `get`, `plan`, `publish` and `delete` operations while preserving their adapters
- **AND** migration-journal and Blogs readiness checks pass before traffic is served
- **AND** source installation runs no migration and does not establish deployment

#### Scenario: Rolling back history controls

- **WHEN** a host rolls back the history interface
- **THEN** it retains the additive schema, history data and compatible writers
- **AND** it does not downgrade to writers that discard localized settings or history counters

#### Scenario: Installing the simplified workflow

- **WHEN** a host installs source for the simplified history workflow
- **THEN** installation does not run a data migration, remove deployed records or alter objects
- **AND** existing schema, authorized transport and startup-readiness requirements still apply

### Requirement: Queryable blog projections

Blogs SHALL retain document and history payloads while maintaining typed search,
slug, publication, author, category and retained-image representations atomically.
Public filtering, counts, ordering and pagination SHALL remain database queries.
Backfills SHALL preserve IDs, content, publication dates and object keys and be
safe to repeat with writers stopped.

#### Scenario: Publishing and retrying

- **WHEN** an article publication commits, fails or is retried
- **THEN** its document, history and queryable representations agree
- **AND** retained history images remain protected and anonymous listings expose only publications

### Requirement: Blog startup readiness

Blog services and cleanup workers SHALL await an automated startup check of the
required schema and all article/history projections. Missing or stale projections
SHALL block operations without repairing data or deleting objects. Successful
readiness MAY be cached per process after old writers have stopped.

#### Scenario: Starting before backfill completes

- **WHEN** a host starts blog reads or cleanup with missing tables, stale projections or missing retained-image references
- **THEN** startup validation fails and operations remain blocked
- **AND** a reviewed backfill followed by a successful retry allows a fresh service to start

#### Scenario: Checking readiness safely

- **WHEN** the readiness check scans existing content
- **THEN** it uses bounded reads under the shared Blogs lock without changing document/history payloads
- **AND** it does not replace the requirement to stop old writers and workers
