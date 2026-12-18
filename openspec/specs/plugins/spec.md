# Plugins

## Purpose

Define a Forge plugin and describe the optional application features distributed
by forge-registry. Read this with [Shared UI](https://github.com/the-factory-forge/home/blob/main/specs/openspec/specs/shared-ui/spec.md) and
[Registry distribution](https://github.com/the-factory-forge/home/blob/main/specs/openspec/specs/registry-distribution/spec.md). The registry manifest
owns the exact shipped files and dependencies; linked guides explain adapters.

## Definition

A **Forge plugin** is an optional, cohesive application feature distributed as
editable source through one or more `@forge` registry items. It combines related
screens or embeddable components with exported types, translated labels and
integration contracts. It is larger than a single UI primitive, but it does not
own the host website or require a runtime plugin loader.

Shared plugin UI is a reusable skeleton for generating websites. Data plugins
provide optimistic UI changes through TanStack Query while hosts retain authoritative
data and transport. Ordinary asynchronous completion belongs to the submitting view.
Site-specific fields, assignment rules and workflows belong in the consuming website.

A **connector** is optional editable source connecting a specific plugin to another
plugin, library or external service. An **adapter** implements its provider or host
interface. Connectors do not require a runtime loader or shared sync engine.
See the [connector guide](../../../docs/connectors.md).

A **service plugin** provides a shared application capability without its own
user-facing screen. Mailing is a service plugin used by features that send email.
Its renderer and server transport remain separate entrypoints.

A **server companion** is a separately installable item that implements a
plugin's server operations, persistence or authentication integration. Its
entrypoint is server-only. A companion belongs to its parent plugin and is not
a second user-facing feature. A plugin can work with host callbacks or a host
implementation of its client contract without its optional companion.

A **host adapter** connects the installed source to a website's routes, session,
transport, storage, email, locale and theme. Hosts keep adapters outside files
managed by registry installation. A **showroom example** is a mock integration,
not production storage or an authorization mechanism.

This definition concerns Forge website features. It does not describe browser
extensions, Codex tool plugins or Better Auth plugins. Forge business tables
belong to the host Drizzle schema, separately from Better Auth configuration.

## Available plugins

The [plugin index](../../../docs/plugins.md#plugin-index) lists purposes, server
companions and integration guides, with links to each plugin's implementation
guidance. The [Blogs specification](../blogs/spec.md) owns article and category
workflows, publication history and persistence. Shared plugin requirements below
also apply to Blogs.

## Requirements

### Requirement: Company settings

Settings SHALL support editing a company without Accounting. The optional accounting-settings connector SHALL require confirmation of payment details for the current issuer.

#### Scenario: Saving company or payment details inline

- **WHEN** the user saves an inline edit
- **THEN** keep the draft visible while pending and available for retry on failure
- **AND** only acknowledge a successful payment confirmation after the host accepts it

#### Scenario: Publishing company details

- **WHEN** a host projects the company to the public site
- **THEN** payment details and verification records remain private

#### Scenario: Changing issuer address

- **WHEN** the address differs from the confirmed issuer
- **THEN** the connector requires confirmation before using that payment configuration

### Requirement: Record table sorting

Record list tables SHALL expose column sort arrows for their comparable data.
The active header SHALL show its direction. Other sortable headers SHALL show an
arrow on hover or keyboard focus. Selecting a different header SHALL activate
that column. Each selection of the active header SHALL reverse its direction.

Record tables SHALL save each table’s last user-selected column and direction
under an owner- and view-scoped localStorage key. Selecting the configured default SHALL remove the saved order. On a new visit, a valid explicit URL sort SHALL take precedence
over that preference. Without a valid URL or saved order, the table SHALL use
its configured default with a visible arrow, or ascending UUID order with no
active header. Sorting SHALL work when browser storage is unavailable.

Hosts SHALL apply the order across authorized matching rows before pagination.
A user selection SHALL reset the page. Restoring a preference SHALL preserve
the requested page and replace the current history entry. URL-bound tables SHALL
restore the order on reload and Back/Forward. Menu item sorting SHALL preserve
the saved display order and restrict manual moves to that order.

#### Scenario: Sorting tickets across pages

- **WHEN** staff select Created by on the second page of matching tickets
- **THEN** the queue returns to the first page with every matching ticket ordered by author before pagination
- **AND** returning from a discussion restores that page and order

### Requirement: Record table status filters

The Supports, Accounting, Products, Blogs, Employees, Customers, Projects and Agent
keys tables SHALL expose a funnel menu that selects a single status or restores
all records. The Reservations toolbar SHALL use the same control for its status
filter across calendar views. Menu item tables SHALL expose independent
visibility and availability filters. The selected option SHALL be indicated in
the menu and on the trigger, with translated labels and semantic status colors.

#### Scenario: Combining filters on a paginated directory

- **WHEN** staff select a status on a later page with search or sorting active
- **THEN** the host SHALL return the first page of matching records, applying the
  status before pagination and preserving the other filters and ordering
- **AND** reload and Back/Forward SHALL restore the selection and its results

#### Scenario: Filtering a multilingual post

- **WHEN** staff select a publication status in Blogs
- **THEN** a post SHALL match if any translation has that status, and the post
  SHALL appear once with all of its translation statuses

#### Scenario: Selecting records after filtering

- **WHEN** staff change a status filter and select all rows
- **THEN** bulk actions SHALL apply only to eligible rows in the filtered view

### Requirement: Products plugin

Products SHALL supply a staff directory, a shared create/edit form, a public catalog and individual published product pages. Hosts SHALL supply a currency, interface translations, routes, authorization and data. The optional Products storage companion SHALL provide a Drizzle schema and version-checked operations.

#### Scenario: Creating a private product

- **WHEN** authorized staff save a name, optionally adding a description, ordered characteristic label–value pairs and a nonnegative price in minor units
- **THEN** the new product is private and absent from public reads
- **AND** incomplete pairs or invalid prices are rejected and failed form saves retain the draft for retry

#### Scenario: Organizing products by category

- **WHEN** authorized staff manage product categories
- **THEN** they can create or rename main categories and their direct subcategories with translated names and a primary-language fallback
- **AND** Products, Blogs and Time Tracking use the same two-level category tree at `/categories`
- **AND** a stale write fails and deletion of an assigned category requires a replacement
- **WHEN** staff select subcategories across several branches for a product
- **THEN** their parents are selected too, clearing a parent clears its children, and the assignments apply across product languages
- **AND** an existing or new product may have no assignments
- **WHEN** a visitor filters the catalog by a category
- **THEN** only published products in that category appear, each once, before pagination, and the URL restores the selection on reload and history navigation
- **AND** the catalog uses the shared public category sidebar to show nested categories and clear the active filter
- **AND** Products owns its assignments and public filters include only categories on published products

#### Scenario: Switching between shared category forms

- **WHEN** staff open `/categories/new` or `/categories/:categoryId`
- **THEN** the category manager shows the creation form or the selected category form
- **AND** the Category action is disabled while the main-category creation form is open
- **WHEN** staff switch forms within the category manager
- **THEN** the current history entry is replaced and browser Back returns to the previous page

#### Scenario: Ordering shared categories

- **WHEN** authorized staff use the header action or a main category’s add action
- **THEN** the editor starts a main category or a direct subcategory of that main category, respectively
- **WHEN** they reorder siblings or change a category’s parent by dragging or saving the edit form
- **THEN** the editor persists the sibling order and the category keeps its identity
- **AND** active product and blog references include the new parent and retain the former parent only if another selected child still needs it
- **AND** time entries retain their category ID and blog history retains its captured assignments
- **AND** failed moves leave the saved tree and all references intact

#### Scenario: Replacing a shared category

- **WHEN** active staff delete a category with assignments or children at `/categories/:categoryId`
- **THEN** they choose a replacement, and all installed participants reassign current uses before deletion in one transaction
- **AND** children retain their identities and move to the replacement main category
- **AND** a colliding sibling name takes the first free numbered suffix starting with `-1`
- **AND** retired blog and product filter links open the listing with the category cleared
- **AND** failure preserves the original tree and assignments

#### Scenario: Adopting the shared tree

- **WHEN** a host imports existing product, blog or time categories
- **THEN** separate categories retain their assignments and translations, and name or path collisions use the same suffix rule
- **AND** running the import again recognizes previously imported records
- **AND** a host can install any participating plugin on its own

#### Scenario: Searching published products

- **WHEN** a visitor searches the catalog
- **THEN** search matches the displayed product name case-insensitively, respects the selected category, and filters published results before pagination
- **AND** search resets pagination while the URL restores the term and category on reload and history navigation

#### Scenario: Editing product translations

- **WHEN** the host supplies multiple content languages
- **THEN** the editor shows a tab for each language and preserves unsaved edits when switching tabs
- **AND** pinning the active language automatically opens the next language, wrapping to the first after the last. Both translations keep their own name, description and characteristics and share one slug and price.
- **AND** unpinning restores the language to its original position as the focused tab
- **AND** one save applies the primary content and optional translations together, requiring a name for each filled language and complete characteristic pairs
- **AND** price and publication status are shared, and catalog reads use the requested translation or fall back to the primary content

#### Scenario: Showing optional product images

- **WHEN** staff save a product with any combination of thumbnail, banner and ordered gallery photos
- **THEN** the catalog shows the thumbnail and the detail page shows the banner and gallery when supplied
- **AND** visitors can swipe or use keyboard-operable controls to browse multiple photos. A single photo has no navigation controls and an empty gallery takes no space.
- **AND** removing images does not change publication or translated content. A name-only product can still be created and published.
- **AND** the editor uses the shared attachment field for banner, thumbnail and gallery photos. Staff can preview or download a selected image, edit its description, remove it or choose another photo from the product.
- **AND** hosts with an upload adapter support file selection and drop. Hosts without one retain validated URL entry.
- **AND** failed photo uploads retain the previous image and the rest of the draft for retry

#### Scenario: Publishing and maintaining a product

- **WHEN** staff publish a name-only or more detailed product
- **THEN** visitors see it in primary-name alphabetical order with its saved details, including a supplied zero price
- **AND** saving edits to a published product updates its public details
- **AND** unpublishing removes it from the catalog and preserves its data for republication
- **AND** staff can toggle publication with the status badge. Without the host publication callback, the badge is read-only.

#### Scenario: Previewing a product URL

- **WHEN** staff edit the product slug or change the editor language
- **THEN** the hint shows the localized public URL with HTTPS and the current host
- **AND** activating the hint opens its URL in a new tab. A separate button copies the displayed URL, appears on hover or keyboard focus, and is visible on touch devices.
- **AND** clearing the slug shows the product ID, including the ID the new product will retain on save

#### Scenario: Opening a public product

- **WHEN** a visitor follows a catalog link or opens a published product by UUID or its optional unique slug
- **THEN** the page shows that product in the requested language using the catalog’s translation fallback
- **AND** a UUID visit replaces the URL with the current slug when present, preserving the locale and query. A product without a slug keeps its UUID URL.
- **AND** unknown, private and deleted products return the same not-found result by either identifier

#### Scenario: Deleting a product

- **WHEN** staff with deletion permission confirm the directory row’s Delete product action
- **THEN** the product is permanently removed from the staff directory and public catalog
- **AND** canceling preserves the record, and a failed deletion restores the row and offers a retry
- **AND** the action is available only when the host supplies the deletion callback

#### Scenario: Finding a product in the staff directory

- **WHEN** staff search by name
- **THEN** the directory filters before paging, with the current query and page owned by the host URL
- **AND** the toolbar, column headings and footer remain available for empty results and while loading

#### Scenario: Reading pages and applying writes

- **WHEN** visitors request a catalog page
- **THEN** the server filters published records before sorting and pagination and returns only catalog fields
- **WHEN** a staff read or write lacks permission, or a write has a stale version
- **THEN** the service rejects that operation without changing the product

### Requirement: Supports plugin

Supports SHALL provide a shared staff queue for website maintenance with a sortable,
searchable, paginated table, nonmodal right-side creation panel and discussion page.
Tickets SHALL require a title, Markdown description and explicit `bug`, `feature`
or `support` type. They SHALL start `open`; every authorized staff member may
comment, close, cancel or reopen any ticket. Customer accounts SHALL be excluded through
fresh membership checks, not inferred from the shared `user`/`admin` roles.

#### Scenario: Starting a ticket from another page

- **WHEN** authorized staff press + beside Support in the sidebar
- **THEN** the mobile drawer closes and the creation panel opens without navigating away
- **AND** the screenshot editor captures the page they were viewing
- **AND** the separate Support link still opens the queue

#### Scenario: Guiding a new ticket description

- **WHEN** staff select a ticket type in the creation panel
- **THEN** the empty description shows a translatable placeholder prompting for steps, observed behavior and expected behavior for bugs, the requested change and its benefit for features, or the help needed and what was tried for support
- **AND** changing the type preserves the description draft

#### Scenario: Attaching the current page to a new ticket

- **WHEN** staff open the creation panel and use the screenshot button beside Images
- **THEN** the editor shows the current viewport without the ticket panel
- **AND** staff can select a region, add red lines and undo them before confirming
- **AND** only the confirmed image is added as a removable PNG under the same image limits
- **AND** canceling the editor discards the capture and keeps the ticket draft
- **AND** capture leaves the draft intact and uploads nothing until submission
- **AND** a capture failure leaves manual image selection available

#### Scenario: Editing a draft attachment

- **WHEN** staff choose Edit beside Remove on a ticket or reply preview
- **THEN** they can crop the image and draw red lines before submitting
- **AND** saving replaces only that file with a static PNG in the same position, even at the attachment limit
- **AND** canceling leaves the original file and draft intact

#### Scenario: Creating and discussing a ticket

- **WHEN** staff submit a valid title, description and type
- **THEN** a locally saved ticket appears in the shared list, ordered by latest activity by default
- **AND** its discussion shows Markdown, authorized image attachments and chronological replies/status changes
- **AND** selected and posted images use the shared attachment card with the filename and size. Staff can remove a selected image before submitting a ticket or reply.
- **AND** comments preserve closed or canceled status until an explicit reopen
- **AND** submitted content has no edit/delete action and author names remain as posted after account changes

#### Scenario: Setting an optional priority

- **WHEN** the host exposes priority editing and staff create or update a ticket
- **THEN** they can select Urgent, High, Medium, Low or No priority and see the saved value in the queue and discussion
- **AND** the queue shows Priority immediately after Status
- **AND** existing tickets without a priority and legacy P4 tickets display No priority

#### Scenario: Refreshing tickets on queue entry

- **WHEN** staff open or return to a queue with a host refresh callback
- **THEN** the queue SHALL call it once after tickets are available and loading succeeds
- **AND** refreshed data, rerenders and changes to list controls SHALL NOT trigger another automatic refresh during that visit
- **AND** the callback distinguishes automatic queue entry (`entry`) from a staff refresh (`manual`)

#### Scenario: Viewing and canceling from the queue

- **WHEN** staff view the request table
- **THEN** every row provides explicit View request and Cancel request actions
- **AND** View opens the discussion, while Cancel sets the distinct `canceled` status without deleting content or history
- **AND** closed and canceled rows retain a disabled cancellation action in the same position
- **AND** the queue title link begins with the short ticket type label (Bug, Feat, or Sup by default) followed by a colon and the title
- **AND** ticket types use muted foreground text in the queue and discussion
- **AND** canceled requests use a neutral gray badge in both themes, while open remains orange and closed remains green
- **AND** cancellation prevents duplicate submissions, rolls back on failure and supports retry
- **AND** successful cancellation refreshes host data through `onChanged`; the detail page can reopen the request

#### Scenario: Acting on a long ticket discussion

- **WHEN** a ticket discussion overflows the viewport
- **THEN** Close ticket (or Reopen ticket) and Post reply remain together in a sticky bottom action bar
- **AND** the bar wraps on narrow screens and respects device safe areas
- **AND** Close ticket uses danger styling and opens a warning dialog before changing status
- **AND** Cancel or Escape preserves status and the reply draft, returning focus to the action
- **AND** pending closure prevents duplicate submission and dismissal; failure retains the dialog for retry

#### Scenario: Rendering untrusted Markdown

- **WHEN** a description or reply contains HTML, unsafe links or remote image markup
- **THEN** raw HTML is disabled, links are sanitized and remote images are not fetched
- **AND** images are displayed only through separately authorized attachments

#### Scenario: Filtering the Support queue by status

- **WHEN** staff choose Open, Closed or Canceled from the toolbar filter
- **THEN** the filter expands to show the status name beside the icon in its badge color, with the status included in its accessible name
- **AND** the queue applies search and status together before counting and paging
- **AND** choosing All statuses clears the filter and collapses the label to the neutral icon, with both transitions immediate for reduced motion
- **AND** each selection resets the page while preserving other URL state, and reload and Back/Forward restore the selection and results

#### Scenario: Ordering the Support queue

- **WHEN** staff open the queue without a valid URL sort or saved preference
- **THEN** Updated shows its descending arrow and the most recently updated tickets appear first
- **WHEN** staff select Title, Status, Created by or Updated by pointer or keyboard
- **THEN** only the active header persistently displays an arrow and exposes its sort direction to assistive technology
- **AND** other sortable headers reveal their arrows on hover or keyboard focus
- **AND** each selection of the active header reverses its direction and saves that order for the next visit
- **AND** Title orders by type and then title within each type, reversing both together
- **AND** the service orders all matching tickets before pagination, breaking ties by newest update and descending ticket ID

#### Scenario: Restoring a table view

- **WHEN** staff search, sort, paginate, reload, return from a discussion or traverse browser history
- **THEN** host-owned URL state restores both controls and results
- **AND** search filters titles/descriptions before the fixed 20-row page
- **AND** choosing a sort resets the page and records its field and direction while preserving search and unrelated URL state
- **AND** new/create remains a labeled primary action and the installed host may place Support above the sidebar profile

### Requirement: Support persistence and private images

The optional `supports-storage` companion SHALL use typed Drizzle schemas for
tickets, activity, attachment references and retry receipts. Every operation
SHALL resolve fresh staff membership and host permission. Create/comment retries
SHALL bind actor, request ID, operation and input, reject conflicting reuse and
commit receipts with the content. Ticket status writes SHALL serialize and skip
duplicate transitions. Browser exports SHALL not import the server companion.

#### Scenario: Uploading and posting screenshots

- **WHEN** staff attach images to a ticket or reply
- **THEN** each submission accepts at most five PNG/JPEG/WebP/GIF images of 10 MiB each
- **AND** the server verifies byte signatures, MIME agreement, size, ownership and unclaimed state
- **AND** bytes are private S3 objects under `<site>/supports/`, with metadata and durable references in SQLite
- **AND** unattached images remain uploader-private until transactionally claimed by a ticket or reply

#### Scenario: Recovering from partial storage failure

- **WHEN** uploading bytes or committing metadata fails
- **THEN** no usable image is reported before both stores are ready
- **AND** a durable reservation supports retry or cleanup without losing the form draft
- **AND** cancellation and bounded maintenance retry failed deletions, retaining tombstones against late retries
- **AND** unattached uploads expire after 24 hours while committed attachments never expire through that cleanup

#### Scenario: Rejecting unauthorized access

- **WHEN** anonymous users, customer accounts or denied staff request records, mutations or images
- **THEN** the service denies access and performs no unauthorized object operation
- **AND** missing storage configuration blocks uploads before object access while authorized text-only operations remain usable

### Requirement: Support connector separation

Core Supports SHALL remain independent of provider-specific fields, bindings,
delivery queues and synchronization engines. External delivery is a separate
connector capability; local success SHALL not imply external receipt. Email
notifications and unread indicators are outside this version.

#### Scenario: Installing a support connector

- **WHEN** a host composes a connector with the optional server mutation hook
- **THEN** local content and outbound work commit in the same transaction
- **AND** enqueue failure rolls back the submission while provider downtime permits local saves
- **AND** trusted validated external imports bypass outbound hooks
- **AND** the optional detail integration slot adds no provider dependency to Supports

### Requirement: Standalone item editor feedback

Standalone blog, menu item, customer and project editors SHALL keep actions sticky
within their form at the viewport bottom. Invalid submission SHALL preserve drafts,
reveal the required language, and scroll to and focus the first invalid field in
form order. Each error SHALL have destructive styling and an associated inline
message. Editing SHALL clear field feedback without moving focus. Server validation
SHALL remain authoritative.

#### Scenario: Loading a standalone record

- **WHEN** a host renders a pending blog, menu item, customer, project or support ticket
- **THEN** Back remains available, a title skeleton and a translated neutral loading badge identify the pending record, and the editor shows its first fields disabled
- **AND** the screen contributes to the shared loading indicator and respects reduced motion
- **AND** record actions and host-supplied record content become available only when the record arrives

#### Scenario: Correcting an item

- **WHEN** staff submit an item with missing or invalid values
- **THEN** the first correction is visible, focused and identified by text and danger color
- **AND** the actions remain usable while scrolling, including on narrow screens
- **AND** actions wrap, respect device safe areas and retain permission and pending states
- **AND** correcting and resubmitting advances to the next remaining correction

#### Scenario: Missing translation or incomplete draft

- **WHEN** a menu item is missing a base-language name while another tab is open
- **THEN** saving reveals the base language and focuses the missing field
- **WHEN** a blog lacks required publication content or a selected category translation
- **THEN** publishing identifies the relevant field or category without losing the draft
- **AND** publication requirements appear beside the correction instead of a permanent generic hint
- **AND** saving an incomplete draft does not require publication-only fields

### Requirement: Optional source installation

Plugins SHALL install through their declared `@forge` items with complete files,
styles and dependencies. Browser exports SHALL remain framework-neutral and
SHALL NOT import server companions or secrets. Installation SHALL NOT register
host routes, grant access, apply database migrations or deploy a website.
Hosts SHALL enable the features they need and retain control of their adapters.

#### Scenario: Installing a plugin

- **WHEN** a host installs a plugin or its server companion
- **THEN** it receives editable source and explicit integration contracts
- **AND** host setup and reviewed migrations remain explicit actions
- **AND** unrelated features are not enabled automatically

### Requirement: Consistent plugin presentation

Plugin pages and their composed controls SHALL follow Shared UI for semantic
colors, status placement, action icons, icon control tooltips, spacing, pointer
cursors, keyboard focus, translations and responsive layouts. Cards and detail summaries SHALL put their
primary status at the top right; tables SHALL retain their status columns.
Errors SHALL use destructive tokens. Statuses SHALL include visible text and
semantic background/foreground pairs independent of customer brand colors.

#### Scenario: Scrolling a plugin table

- **WHEN** a table overflows horizontally at any viewport width, including mobile
- **THEN** its action header and row action cells SHALL remain pinned to the right edge
- **AND** the remaining columns SHALL scroll beneath a themed action surface without obscuring the controls
- **AND** action order, tooltips, keyboard focus, disabled states and deletion confirmation SHALL remain available

#### Scenario: Choosing editors and action feedback

- **WHEN** a plugin presents editing or mutation feedback
- **THEN** Short actions SHALL use dialogs and complex editors SHALL use dedicated pages.
  Plugins SHALL reuse shared table and search components where applicable, retain
  user input after failed mutations and expose loading, empty and error states.
  Brief successful save, update and action confirmations SHALL use dismissible,
  fixed toasts without moving page content. They SHALL announce the result, retain
  keyboard focus and expire after five seconds, paused while hovered or focused.
  Validation errors, recovery instructions and booking receipts SHALL remain with
  their controls or content. Standalone plugin entrypoints SHALL provide their own
  toast context; a persistent host provider SHALL support a shared queue across
  client-side navigation. Hosts SHALL be able to translate messages and dismissal.
  All plugin notifications, including Drive, SHALL reuse the renderer, bottom-right
  queue and status/action footer from Shared UI's shared toast presentation contract.

#### Scenario: Discovering plugin examples

- **WHEN** a user looks for a plugin or server companion in the showroom
- **THEN** Every user-facing plugin SHALL have a discoverable showroom example under All
  and Plugin. Server companions SHALL be documented with their parent's example.

#### Scenario: Moving between plugins

- **WHEN** a staff member opens a different plugin
- **THEN** familiar actions retain their icons, accessible names, spacing and cursors
- **AND** statuses retain their meaning and readable text in both themes

#### Scenario: Progressive loading across plugin screens

- **WHEN** a plugin reads its initial data or refreshes an authorized record
- **THEN** known containers, headings, labels and table columns render immediately with translated loading feedback and placeholders only for unknown values
- **AND** regions with a refresh button show loading there while other regions use a gray loading status
- **AND** Back, permitted tabs and independent sections remain usable while the main read is pending
- **AND** refreshes retain authorized data and drafts, while controls requiring unavailable data or unresolved permissions remain disabled or withheld
- **AND** placeholders respect reduced motion, remain hidden from assistive technology, and do not imply a role, business status or access grant

#### Scenario: Sharing loading feedback

- **WHEN** a host mounts the shared loading provider and indicator beneath its navbar
- **THEN** plugin read and refresh states contribute to one activity queue
- **AND** the indicator waits 300ms after the final activity finishes before hiding, including failed operations
- **AND** unmounting releases activity, nested providers reuse the queue, and hooks preserve behavior without a provider

#### Scenario: Refreshing plugin data

- **WHEN** a plugin offers refresh or reload, including error recovery
- **THEN** the idle control shows `RefreshCwIcon` with a translated accessible name and matching tooltip
- **AND** during loading it announces the read, prevents duplicate requests and shows the orange refresh icon spinning unless reduced motion is requested
- **AND** a failed read replaces the icon with `RefreshCwOffIcon` and a translated **Error** label in the same control, announces the failure and offers keyboard-accessible retry
- **AND** the region omits duplicate loading and error messages and returns to its normal controls after success

#### Scenario: Saving a project or another plugin record

- **WHEN** a save completes successfully
- **THEN** a fixed toast confirms the update without moving the form or stealing focus
- **AND** a later successful save can show the confirmation again after dismissal
- **AND** a failed save retains the user's draft and displays its error beside the form

### Requirement: Optimistic plugin actions

Predictable data mutations in Employees, Customers, Projects, Blogs, Drive, Menus
and Reservations SHALL update visible records, statuses, ordering or lists before
the response using TanStack Query. Rejection SHALL remove only the temporary
change, retain current host data and show a translated error. Forms SHALL retain
drafts and destructive confirmations SHALL retain recovery controls.

#### Scenario: A mutation is rejected

- **WHEN** a user confirms deletion, changes a record or reorders items
- **THEN** the view updates before the request completes
- **AND** rejection restores the prior view without overwriting unrelated host updates
- **AND** error feedback and retry controls remain available

#### Scenario: A save succeeds

- **WHEN** the server returns a saved record or the host refreshes data
- **THEN** the UI reconciles canonical IDs, versions, ordering and permissions
- **AND** temporary records are removed and success feedback follows confirmation

### Requirement: Optimistic mutation isolation

Hosts SHALL retain transport, authorization, cache keys and route ownership.
Existing callbacks and clients SHALL remain compatible. Standalone plugin
instances SHALL work without a mandatory provider or shared server-process
Query state. Pending mutations SHALL prevent duplicate submissions and mutations
against temporary records. UI mutations SHALL NOT retry automatically, queue
for reconnect or persist callbacks or private records to browser storage.

#### Scenario: Changing scope during a request

- **WHEN** a user changes resource, account or filtered page during a mutation
- **THEN** temporary data is not applied to another scope
- **AND** optimistic state grants no access to protected data

#### Scenario: An ordinary mutation outlives its owner

- **WHEN** a client or resource is replaced, or its view unmounts, before completion
- **THEN** the old result SHALL NOT overwrite the new draft, close its dialog or emit completion feedback
- **AND** a replacement operation SHALL retain its own pending state
- **AND** the request MAY still finish on the server
- **AND** confirmed deletion and Drive recovery SHALL retain their separately specified lifetimes

#### Scenario: History publication starts

- **WHEN** the user accepts a publication plan and publishing starts
- **THEN** Blogs SHALL preview Published until the request settles
- **AND** rejection SHALL remove the preview and retain recovery controls

#### Scenario: Installing updated source

- **WHEN** a consumer installs an updated plugin
- **THEN** its declared dependencies include the optimistic mutation utility
- **AND** existing data callbacks remain usable without adopting showroom infrastructure

#### Scenario: Refreshing an unsubmitted customer or project deletion

- **WHEN** a Customer or Project confirmation is open before submission
- **THEN** its target ID stays fixed while its displayed name follows current host data
- **AND** removing that record or changing the view closes the confirmation

#### Scenario: Refreshing a submitted customer or project deletion

- **WHEN** host data removes a Customer or Project, or its view changes during deletion
- **THEN** the submitted callback finishes against its original ID
- **AND** row or trigger removal does not discard the confirmation while its owner remains mounted
- **AND** rejection retains current host data and shows an error without restoring stale records
- **AND** retry requires the original record in the same view with deletion still enabled

#### Scenario: Returning from customer or project deletion

- **WHEN** a Customer or Project confirmation closes
- **THEN** focus returns to its original trigger if available, otherwise to the owning list or form
- **AND** completion does not move focus or show feedback after the owner unmounts

### Requirement: Server-confirmed operation results

Authentication, impersonation, file transfer, email delivery, management-link
revocation and new booking receipts SHALL retain server-confirmed completion.
Navigation needing a server-issued ID SHALL wait for it. Success toasts SHALL
follow the server response. Rescheduling MAY preview returned availability-slot
endpoints while retaining server capacity checks and final resource assignment.

#### Scenario: A reservation move fails

- **WHEN** the selected slot becomes unavailable before the server saves it
- **THEN** the preview reverts to the existing reservation
- **AND** the form retains the requested values and displays the failure

### Requirement: Form submission shortcut

Plugin forms, including standalone editors, account forms and the Agents composer,
SHALL submit through their existing primary form button on Cmd+Enter on macOS or
Ctrl+Enter on Windows/Linux. The shortcut SHALL preserve native validation,
disabled states, pending guards and failure recovery. It SHALL apply only to
keyboard events inside the form or its active dialog, ignore repeated or composing
key events and leave ordinary Enter behavior intact outside the Agents composer. It SHALL NOT activate
unrelated actions or skip a confirmation step.

#### Scenario: Submit a form with the keyboard

- **WHEN** a user presses Cmd+Enter or Ctrl+Enter inside an enabled form
- **THEN** the same form action runs as clicking its submit button
- **AND** invalid fields block submission and failed saves retain entered values

#### Scenario: Send an Agents message

- **WHEN** an operation is selected and the composer can send a message
- **THEN** Cmd+Enter or Ctrl+Enter sends the current draft once
- **AND** ordinary Enter sends once and Shift+Enter inserts a newline
- **AND** empty drafts, repeated keys and composing input do not send
- **AND** the shortcut does not approve a proposed agent action

#### Scenario: Disabled or unrelated actions

- **WHEN** the submit button is disabled, the key repeats or text composition is active
- **THEN** the shortcut performs no mutation
- **AND** events in a nested portal do not submit an enclosing form or dialog

### Requirement: Host-owned authorization and data

Hosts SHALL supply business data, branding, translations, route destinations and
fresh server authorization. UI capabilities and hidden controls SHALL NOT replace
server permission checks. Plugin clients SHALL report safe errors without
exposing credentials, database details or another user's private data.
Server operations SHALL validate inputs and documented concurrency rules.

#### Scenario: A hidden action is called directly

- **WHEN** an unauthorized user bypasses the UI and submits a protected operation
- **THEN** the host or server companion rejects it using fresh authorization
- **AND** no mutation is performed

### Requirement: Auth plugin

`@forge/auth` SHALL provide `LoginForm`, `AuthLayout`, sign-in/out controls,
password recovery/reset/change forms, an access-denied page, and reusable account
profile/security components (`AccountPage`, `AccountSecurity`, `AgentKeys`).

#### Scenario: Connecting authentication UI to the host

- **WHEN** a host integrates the shared authentication components
- **THEN** It SHALL accept
  host callbacks, destinations and translated labels, prevent duplicate submissions
  and retain entered values after failures. Credentials SHALL NOT be persisted in
  browser storage. Optional Google sign-in SHALL appear only when configured.
  The host SHALL own sessions, OAuth, password policy, reset-token validation,
  email delivery, rate limiting and navigation. Auth SHALL NOT install a provider.

#### Scenario: Mandatory verification and passkeys

- **WHEN** the host requests enrollment or verification
- **THEN** Auth SHALL render a local QR, manual key and backup codes for enrollment or accept an authenticator or recovery code for verification
- **AND** Auth SHALL offer passkey sign-in and named registration and removal via host callbacks without exposing a two-factor disable control
- **AND** the host SHALL own session enforcement, verification and credential storage

#### Scenario: Showing the remembered session duration

- **WHEN** Remember me is checked and the host supplies a localized session duration
- **THEN** the form shows the duration beside the checkbox label
- **AND** the duration disappears when Remember me is unchecked

#### Scenario: Sign-in fails

- **WHEN** password or Google sign-in fails
- **THEN** the shared error toast announces the translated message for that method without moving the form
- **AND** entered credentials remain available for retry

#### Scenario: Authentication before hydration

- **WHEN** authentication forms or sign-in/out controls are server-rendered before their client handlers are ready
- **THEN** their inputs and action buttons remain disabled until hydration completes
- **AND** authentication forms declare POST so native submission cannot put credentials in a URL
- **AND** after hydration, host callbacks, validation, duplicate prevention and failure recovery remain available
- **AND** this behavior does not require a host router or framework-specific hook

#### Scenario: Opening a prefilled recovery page

- **WHEN** a visitor follows the login recovery link after entering an email
- **THEN** the link carries the encoded email as a query parameter
- **AND** the host can use that parameter to prefill the editable recovery form when opening, sharing or reloading the link
- **AND** the reset request still requires form submission

#### Scenario: Password recovery

- **WHEN** a visitor requests password recovery
- **THEN** the UI invokes the host callback and presents neutral confirmation
- **AND** the host validates reset links and performs password changes on the server

The account page SHALL provide a default profile summary, editable name, read-only
email and About/Security tabs. Hosts MAY supply their own summary and routed content
instead, preserving custom forms and navigation without mounting duplicate default
panels. Key creation SHALL be available only when the host supplies its callback;
listing and confirmed deletion SHALL remain available independently. Keys SHALL
support names, expiry within 90 days and Created/Last used/Expires metadata with
explicit expired and host-supplied revoked status.
A newly created secret SHALL appear only once and SHALL be cleared on dismissal
or unmount; key lists SHALL contain metadata only. Deletion SHALL require confirmation.

Account security SHALL distinguish a session's recorded sign-in method from its
linked providers, including unknown provenance for older sessions. Password controls
SHALL appear only for credential accounts with the corresponding host integration.
Session lists SHALL identify the current session and offer logout only for others.
The UI SHALL preserve drafts after failures, prevent concurrent submissions and
support translated labels, loading, empty, error and retry states.

Hosts SHALL own encryption, verification and last-use tracking, persistence,
expiry enforcement, migrations and fresh authorization. Hosts SHALL reject foreign
key/session operations and current-session revocation regardless of UI state.
Session tokens, key hashes and ciphertext SHALL NOT enter the UI data contract.

#### Scenario: Create a named key and retry a failure

- **WHEN** a key creation callback fails
- **THEN** the UI retains the name and expiry and permits retry without duplicate requests
- **WHEN** creation succeeds
- **THEN** the UI displays the returned secret once, clears it on dismissal, and lists metadata only

#### Scenario: Review a GitHub account and revoke another session

- **WHEN** the host supplies a GitHub account without a credential provider
- **THEN** account security shows the recorded sign-in method without password controls
- **AND** the user can request logout of another session but not the current session
- **AND** the host verifies session ownership before revocation

#### Scenario: Preserve a host profile and restricted key management

- **WHEN** a host supplies its own summary, routed profile content and no key-creation callback
- **THEN** its forms, navigation, avatar actions and validation remain in control of the host
- **AND** default About/Security panels and key creation controls are absent
- **AND** owned keys can still be listed and deleted with confirmation, including revoked keys
- **AND** the host enforces creation and deletion permissions on every server request

### Requirement: Account plugin sections

`AccountPage` SHALL accept host-authorized plugin tabs with unique IDs excluding
`about` and `security`, translated labels and content. About and plugin panels
SHALL mount immediately and retain drafts across tab switches. Security SHALL
unmount when inactive to clear secrets. Controlled values/callbacks SHALL support
host URL state while uncontrolled and custom-content usage remain compatible.
Plugin fields SHALL stay in their own tabs; URL state SHALL NOT include form values.

#### Scenario: Switch between account sections

- **WHEN** a user edits a supplied plugin field and switches tabs using a pointer or keyboard
- **THEN** the field retains its draft on return and hidden panels remain inaccessible to focus
- **AND** supplied panels initialize before selection, with hosts controlling loading and subscriptions

#### Scenario: Remove the selected plugin section

- **WHEN** the host removes a selected plugin tab
- **THEN** the adapter validates the selected ID, falls back to About and unmounts the removed panel, discarding its draft
- **AND** showroom URLs restore the available selection on reload and Back/Forward

### Requirement: Account email change requests

Auth SHALL provide optional `AccountEmailChange` UI, also through
`AccountPage.onChangeEmail`, for any host-authorized account without an admin
restriction. It SHALL mark the email field required, block concurrent submissions,
retain failed input and reserve feedback space. Success SHALL clear input and
request confirmation without changing identity. Hosts SHALL own authorization,
validation, CSRF protection, throttling, delivery and confirmation-token validity.

#### Scenario: An authorized member requests an email change

- **WHEN** the host supplies the callback for a non-administrator account
- **THEN** the required field shows a visible asterisk hidden from assistive technology and retains native required semantics
- **AND** the callback receives the requested address while the host derives the target from a fresh session
- **WHEN** the request succeeds
- **THEN** the form reports confirmation is required without replacing the current email or marking it verified
- **AND** later requests remain possible under host policy; request feedback does not persist across reloads

#### Scenario: A pending or failed request

- **WHEN** a user submits twice or switches tabs during a pending request
- **THEN** the host callback runs once and the form remains pending on return
- **WHEN** the request fails
- **THEN** the entered address remains available for retry and feedback does not move the submit button

#### Scenario: Install the optional request form

- **WHEN** a host installs Auth source
- **THEN** no provider endpoint is enabled and no account identity changes
- **AND** the host must wire authorized requests and provider confirmation before enabling the form

### Requirement: Agent key selection and bulk deletion

Auth agent-key tables SHALL support row selection, mixed-state select-all and a
persistent bulk delete action, disabled with neutral pagination colors when no
rows are selected. Confirmation SHALL identify selected keys and
reuse the existing per-key callback. Failed keys SHALL remain selected for retry
without repeating successes. Loading, errors and pending operations SHALL disable
selection and deletion. Labels SHALL be host-overridable; authorization remains
host-owned.

#### Scenario: Select some or all keys

- **WHEN** a user selects one of several key rows
- **THEN** the header checkbox shows its mixed state and the bulk delete action becomes enabled
- **WHEN** the user activates select-all and then activates it again
- **THEN** all supplied rows are selected and then none are selected
- **AND** keyboard activation exposes the same states without moving table rows
- **AND** removed or unavailable metadata no longer contributes to selection

#### Scenario: Cancel or confirm bulk deletion

- **WHEN** a user opens bulk deletion
- **THEN** the confirmation names only the selected keys
- **AND** cancel leaves keys and selection unchanged without calling the host
- **WHEN** the user confirms
- **THEN** each selected key is passed once to the existing deletion callback
- **AND** selection controls and duplicate deletion remain disabled until completion
- **AND** key rows remain visible until the host supplies updated metadata
- **AND** the shared deletion session owns confirmation, pending state and failure-only retry
- **AND** unmounting the key control stops later calls without claiming to cancel an already sent request

#### Scenario: Retry partial deletion failure

- **WHEN** one selected key fails to delete and another succeeds
- **THEN** remaining deletions are still attempted and the error identifies retryable keys
- **AND** successful keys leave the selection and confirmation
- **WHEN** the user retries
- **THEN** only the failed keys are submitted again

### Requirement: Single-entry password forms

Auth reset and change forms SHALL collect the new password once, without a
confirmation field.

#### Scenario: Submitting reset and change forms

- **WHEN** an auth reset or change form is presented or submitted
- **THEN** Signed-in change forms, including account security, SHALL
  also require the current password. The change callback SHALL receive
  `{ currentPassword, newPassword }`. Each password field SHALL have an independent
  translated Show/Hide control. The current password SHALL NOT be constrained by
  the new-password length policy. Forms SHALL enforce that policy for new passwords,
  block concurrent submissions, retain failed drafts and clear credentials and
  visibility after success.

#### Scenario: Enforcing host password-change authority

- **WHEN** a host handles recovery or authenticated password changes
- **THEN** Hosts SHALL validate reset tokens for recovery, or a fresh signed-in session and
  the current password for authenticated changes. They SHALL enforce password
  policy, CSRF protection, session revocation and onboarding rules, deriving the
  target account from trusted server state. Hosts that adopted a new-password-only
  callback SHALL restore current-password validation with the UI; source installation
  alone SHALL NOT enable the change. The showroom SHALL expose authenticated changes
  through Account Security and email recovery through sign-in, without a standalone
  `/change-password` route. The exported page component MAY remain for existing hosts.

#### Scenario: Change a password while signed in

- **WHEN** a signed-in user submits their current password and a valid new password in account security
- **THEN** the form sends both values to the host callback
- **AND** the host validates the session and current password before changing only that session user's password
- **AND** no new-password confirmation is requested

#### Scenario: Missing or incorrect current password

- **WHEN** the current password is absent
- **THEN** the form prevents submission
- **WHEN** the current password is incorrect or a caller bypasses the form
- **THEN** the server rejects the change without changing credentials

#### Scenario: Reset a forgotten password

- **WHEN** a visitor requests recovery from sign-in and follows a valid recovery link
- **THEN** the reset form requests only the new password
- **AND** the host validates token expiry and single-use rules before changing credentials
- **AND** an invalid token produces an error without changing credentials

#### Scenario: Retry a failed password submission

- **WHEN** password validation or the callback fails
- **THEN** entered values remain available, errors are accessible and concurrent submissions are blocked
- **AND** a successful retry clears and hides both passwords

#### Scenario: Call a change endpoint without a valid session

- **WHEN** a caller invokes a signed-in password change without a valid session
- **THEN** the host rejects the request without changing any password

### Requirement: Email verification login feedback

Auth SHALL support an editable initial email and optional verification result.
Success SHALL show one translated dismissible toast per form mount; failure SHALL
show recovery guidance without a success toast. Hosts SHALL verify tokens on the
server and return to localized login at their configured origin with the recipient
email. Provider errors SHALL override success hints. Presentation state SHALL NOT
grant sessions or verify accounts.

#### Scenario: Follow a valid confirmation email

- **WHEN** a guest follows a valid verification link
- **THEN** the provider verifies the account and returns to localized login
- **AND** the email is prefilled, remains editable and a translated toast confirms verification
- **AND** sign-in and required password changes retain their existing behavior

#### Scenario: Follow an invalid confirmation email

- **WHEN** the verification provider rejects a link
- **THEN** login shows recovery guidance and no success toast
- **AND** the account remains unverified and the password field remains usable

#### Scenario: Issue an email without an explicit callback

- **WHEN** a host sends verification mail with an absent or root callback
- **THEN** its delivery adapter supplies the localized login destination and recipient
- **AND** HTML and plain text retain the same issued token and confirmation URL

#### Scenario: Existing host installation

- **WHEN** a host omits the new optional login props
- **THEN** the form retains its normal sign-in behavior without verification feedback
- **AND** installing source does not change routes, token policy, account state or email delivery

### Requirement: Employees plugin

`@forge/employees` SHALL provide an admin-only directory, a short creation dialog,
a directly addressable edit page, deletion confirmation and verification actions.

#### Scenario: Picking an employee

- **WHEN** a host opens the employee picker with authorized options
- **THEN** it SHALL filter by name or email, indicate the current selection and return the chosen ID
- **AND** an optional field SHALL support clearing the selection
- **AND** keyboard users SHALL be able to reach the last option above the frosted lower edge
- **AND** the Employees showroom SHALL expose the picker in its admin preview controls

#### Scenario: Assigning and displaying account roles

- **WHEN** an administrator invites or edits an account
- **THEN** the role selector SHALL offer Unknown, Customer, Employee and Admin, with Employee selected for new invitations
- **AND** the directory and profile SHALL display the account's role, and the directory SHALL support role search and sorting
- **AND** legacy `user` accounts SHALL appear as Employee and keep their stored role unless reassigned
- **AND** the host SHALL define the permissions and route access associated with each role

#### Scenario: Assigning an employee function

- **WHEN** an administrator invites or edits an employee
- **THEN** an optional Function selector SHALL offer Apprentice, Junior and Senior
- **AND** the selection SHALL persist with the account and may be cleared
- **AND** an omitted update SHALL preserve the stored function

#### Scenario: Authorizing employee operations and onboarding

- **WHEN** an administrator manages employee accounts
- **THEN** The UI SHALL require the current
  session's admin role. `@forge/employees-server` SHALL provide
  `createEmployeeService` around the host's Better Auth admin API, validate inputs
  and reject missing, banned, non-admin or onboarding actors.

#### Scenario: Creating a password-free employee account

- **WHEN** an administrator creates an employee account
- **THEN** Creation SHALL accept
  name, email and role without an administrator-supplied password. The host SHALL
  issue a cryptographically random, expiring, single-use invitation through which
  the recipient chooses their own password. Forge default links SHALL expire after
  one hour. Before acceptance the account SHALL have no assigned password and SHALL
  remain pending onboarding.

#### Scenario: Completing employee invitation acceptance

- **WHEN** a recipient accepts a valid employee invitation
- **THEN** Successful acceptance SHALL preserve its role, clear
  the pending flag, mark the invited email address verified, and revoke existing
  sessions and outstanding links. Verification SHALL be persisted before automatic
  sign-in and SHALL remain valid if subsequent session creation fails.

#### Scenario: Rejecting invalid ownership proofs

- **WHEN** an invitation is invalid or expired, or a signed-in user changes a password
- **THEN** Invalid or
  expired invitations and ordinary signed-in password changes SHALL NOT establish
  email ownership. Adoption SHALL NOT retroactively verify existing accounts without
  proof of address ownership.

#### Scenario: Entering the site after activation

- **WHEN** employee invitation acceptance has completed
- **THEN** After acceptance,
  the host SHALL sign in the recipient with their chosen password and enter the
  localized destination allowed for their role. The recipient SHALL be derived from
  the validated invitation, not an arbitrary submitted email. If session creation
  fails after activation, the host SHALL preserve activation and offer ordinary login
  without requiring reuse of the consumed token.

#### Scenario: Delivering and recovering invitations

- **WHEN** the host creates or resends an employee invitation
- **THEN** The host SHALL await invitation delivery and report its actual result. Failed
  delivery SHALL preserve the newly created account and expose a resend action
  without repeating creation. Unconfigured delivery SHALL prevent creation. Resending
  SHALL replace previous links. Administrator account changes SHALL invalidate
  outstanding access links. Public password recovery SHALL retain neutral responses.
  Existing temporary-password accounts SHALL retain their onboarding guard until
  setup completes; adoption SHALL NOT reset existing credentials or migration history.

#### Scenario: Opening the employee editor by URL

- **WHEN** an administrator follows a directory edit link or opens `/employees/:id` directly
- **THEN** the page loads that employee by ID independently of directory pagination and filters
- **AND** a missing employee shows a return link to the directory and no editable form

#### Scenario: Viewing an employee profile

- **WHEN** an administrator opens an employee's page
- **THEN** its summary shows the employee's photo or initials, name, copyable email, role and any supplied LinkedIn profile link
- **AND** the summary omits email verification status
- **AND** About shows the existing employee details, and switching to the optional host-supplied Time tab and back preserves unsaved account edits
- **AND** when Time tracking is installed, the Time tab can show the selected employee’s weekly entries using the same list as the tracker. Only the employee’s own time has add, edit and delete actions.

#### Scenario: Changing an employee account

- **WHEN** an administrator edits an employee account
- **THEN** Editing an email SHALL reset verification only when it changes; administrators
  SHALL NOT demote themselves.
- **AND** Save SHALL be disabled when the account fields match their saved values

#### Scenario: Showing employee state

- **WHEN** the directory displays employee verification or access state
- **THEN** Active/verified states SHALL use success colors, unverified states pending colors,
  and disabled access canceled colors. The list SHALL NOT expose an access toggle.
  Row controls SHALL follow [stable table row actions](https://github.com/the-factory-forge/home/blob/main/specs/openspec/specs/shared-ui/spec.md#requirement-stable-table-row-actions),
  including disabled self-delete and unavailable verification/invitation controls.

#### Scenario: The current employee cannot delete their own account

- **WHEN** an administrator views their own employee row alongside other employees
- **THEN** every row shows verification/invitation, edit and delete in the same positions
- **AND** self-delete remains visible and disabled without opening a confirmation or invoking deletion
- **AND** another employee's enabled delete action still requires confirmation

#### Scenario: Verification is unnecessary or unavailable

- **WHEN** an employee has a verified email and no pending invitation, or the account is banned
- **THEN** the send action remains visible and disabled without moving edit or delete
- **AND** an eligible pending invitation retains resend even if the email is already verified

#### Scenario: Controlling public profile visibility

- **WHEN** a host offers employee profile publication
- **THEN** Hosts MAY supply public-profile visibility independently of account access.
  The directory and edit-page statuses SHALL show the shared switch indicator and act as an
  immediate toggle only when the host provides a visibility callback. The directory
  SHALL preview the change while pending and restore the previous status on
  failure, preserving unsaved account fields. The host SHALL authorize, validate
  and persist publication separately from account updates and refresh the employee
  data. Without the callback, the status SHALL remain read-only.

#### Scenario: Inviting an employee

- **WHEN** an administrator submits a valid name, email and role
- **THEN** a pending account is created without credentials and receives a setup link
- **AND** accepting that link sets the recipient's chosen password with the assigned role
- **AND** replaying, replacing or expiring the link prevents subsequent acceptance

#### Scenario: An invited user chooses their password

- **WHEN** an eligible recipient accepts a valid invitation and sets their password
- **THEN** the host creates a session and opens their localized permitted destination without another login form
- **AND** the stored account, new session and refreshed directory show the invited email as verified
- **AND** cached data from a previously signed-in account is cleared
- **AND** failed session creation leaves activation complete and ordinary login available
- **AND** invalid, expired or consumed invitations do not grant access

#### Scenario: Invitation delivery fails

- **WHEN** the account is created but email delivery fails
- **THEN** the administrator sees the failure and can resend for that same account
- **AND** the creation form prevents accidentally creating a duplicate

#### Scenario: Toggling an employee's website visibility

- **WHEN** an administrator activates the visibility toggle in an employee row or its edit page
- **THEN** the host visibility callback runs without submitting account edits
- **AND** duplicate actions are disabled until it finishes
- **AND** a failed save restores the prior status and shows a retryable error

#### Scenario: An ordinary employee opens employee management

- **WHEN** the current session lacks the admin role
- **THEN** employee management UI renders nothing and protected operations fail
- **AND** the host guards the route before loading employee records

### Requirement: Employee deletion with related data

Employees SHALL support host-provided deletion previews grouped by data source,
with links, explicit decisions and optional replacement identities. Single and bulk
deletion SHALL use the same configured adapter. Hosts SHALL validate fresh admin
authorization, preview versions, complete choices and eligible replacements, then
atomically process related data and account removal. Self-deletion SHALL fail.
The default provider-removal path SHALL NOT bypass a configured transaction.

#### Scenario: Reviewing articles and another plugin's records

- **WHEN** an administrator opens deletion for an employee with related records
- **THEN** the dialog shows each supplied group and expandable affected-item links
- **AND** confirmation requires the group's valid choice and any required replacement

#### Scenario: Related data changes or processing fails

- **WHEN** confirmation uses a stale preview or any related operation fails
- **THEN** no partial account deletion is reported as successful
- **AND** the dialog retains feedback and can reload the preview

### Requirement: Optional optimized employee photos

Employee photo controls SHALL remain optional and show a placeholder without a
photo. Configured uploads SHALL use the shared crop dialog to prepare WebP bytes
before upload. Hosts MAY override output dimensions. Invalid images and failed
uploads SHALL preserve other edits and allow retry or cancellation.

#### Scenario: Uploading or omitting a photo

- **WHEN** an employee has no photo
- **THEN** the photo control imposes no required-file validation
- **WHEN** the employee opens the avatar photo control
- **THEN** the shared media library offers a new upload and any images from the host-authorized library
- **WHEN** the employee selects an uploaded or library image
- **THEN** crop confirmation prepares the configured WebP output before upload
- **AND** host adapters follow [the upload contract](https://github.com/the-factory-forge/home/blob/main/specs/openspec/specs/host-integration/spec.md#requirement-user-uploaded-file-persistence) through existing optional photo callbacks
- **AND** a successful upload stores the bytes in S3 and persists only metadata and a durable reference in SQLite

#### Scenario: Employee photo upload fails

- **WHEN** image decoding or the host upload fails
- **THEN** accessible feedback supports retry or cancellation
- **AND** unrelated form values remain intact
- **AND** missing or unavailable S3 leaves the previous photo unchanged without a database-byte fallback

#### Scenario: An existing host does not enable photo uploads

- **WHEN** the host omits the optional photo upload callback
- **THEN** employee management remains usable without an upload feature or required S3 configuration
- **AND** installing Employees does not create photo storage, public profiles or a data migration

### Requirement: Employee photo access and lifetime

Hosts SHALL validate file bytes and fresh authorization before photo writes and
authorize reads independently of object keys under the host's access policy.
Public profiles and their publication rules SHALL remain host-owned.
Replacement, canceled edits and employee deletion SHALL preserve referenced
photos and retain recoverable cleanup information for
unreferenced objects. A failed S3 deletion SHALL NOT lose the cleanup reference.

#### Scenario: Reading an employee photo

- **WHEN** a caller requests an employee photo
- **THEN** the host authorizes the request under its existing photo access rules
- **AND** knowing an asset ID or S3 key does not grant access to a protected photo
- **AND** installing Employees does not introduce public profiles or change the host's publication rules

#### Scenario: Replacing a photo or canceling an edit

- **WHEN** a replacement upload fails or the editor discards the new selection
- **THEN** the previously saved profile and photo remain readable
- **AND** uploaded but unreferenced objects can be cleaned without deleting a referenced photo

#### Scenario: Removing an employee while storage is unavailable

- **WHEN** authorized employee deletion commits but S3 object removal fails
- **THEN** removed employee references no longer grant access to their photos
- **AND** durable cleanup references survive account deletion and allow removal to be retried
- **AND** related-data decisions retain their existing database transaction guarantees

### Requirement: Customers plugin

`@forge/customers` SHALL provide a searchable directory, a creation page and an
About editor for customer contact, company and address fields.
The creation header SHALL show a fixed-size avatar using the current draft's initials.
Single-record deletion SHALL follow the target, refresh and focus behavior in
the optimistic mutation isolation requirement.

#### Scenario: Integrating customer records and access

- **WHEN** a host displays, creates or edits a customer
- **THEN** Company name
  SHALL take precedence over contact name when displaying a customer. Optional
  host callbacks SHALL enable deletion, verification and impersonation actions.
  The detail page SHALL accept host-supplied Projects and Sync content. Customers
  SHALL NOT install project persistence, a sync provider or customer file storage.
  Customer creation and editing SHALL submit contact fields without passwords.
  A host that provisions account access SHALL issue an expiring, single-use invitation
  so the recipient chooses their own password. Creation and editing SHALL require a real, unique email. The host owns
  invitation delivery and acceptance. Existing email-less records SHALL remain
  untouched until a separate host adoption decision; new accounts SHALL NOT use
  placeholder addresses or silently attach an existing identity.
  Verified/unverified indicators SHALL use success/pending colors; disabled access
  SHALL use canceled colors.

#### Scenario: Entering customer contact details

- **WHEN** staff open the creation form or About editor
- **THEN** Full name and Company name share the first row, followed by Email and Phone number
- **AND** narrow layouts stack the fields in that same reading and keyboard order

#### Scenario: Previewing a customer avatar during creation

- **WHEN** staff type or clear company, contact name or email fields before saving
- **THEN** the creation avatar updates immediately using company name, contact name, then email in that order
- **AND** empty or whitespace-only values show `?` without changing the avatar's size

#### Scenario: Offering customer verification choices

- **WHEN** a host offers customer email verification through a badge
- **THEN** Customer email verification badges in the detail summary and table SHALL offer
  Verified and Unverified choices when a host verification callback is supplied.
  Without that callback they SHALL remain informational. Verification changes SHALL
  preserve contact drafts, update optimistically and roll back on rejection.
  Account bans SHALL remain outside this action. Hosts SHALL authorize each write.

#### Scenario: Changing customer verification

- **WHEN** staff select a verification state from a customer badge
- **THEN** the host receives the customer ID and selected verification value
- **AND** pending controls prevent conflicting writes and successful updates show a toast
- **AND** a rejection restores the prior state, retains drafts and allows retry in the menu

#### Scenario: Composing a customer's projects

- **WHEN** a host supplies project content for a customer
- **THEN** the customer's Projects section renders that content
- **AND** the host owns fetching, authorization, persistence and navigation

### Requirement: Accounting plugin

`@forge/accounting` SHALL install Offers and Invoices together. Both directories SHALL be reachable under Accounting in the intranet and customer detail, and use the same customer-scoped views. Customers SHALL remain a required relationship without requiring a login account. Products, Mailing and Swiss QR connectors, storage and PDF generation SHALL be optional companions.

#### Scenario: Reading commercial line amounts

- **WHEN** staff view or edit offer or invoice line items, or generate their PDF
- **THEN** unit price and net column headers SHALL include the document currency, line amounts SHALL omit the currency, and totals SHALL retain it
- **AND** on-screen line numbers SHALL remain visible with a visually hidden, accessible position column header

#### Scenario: Rounding commercial documents

- **WHEN** a new offer or invoice in CHF has discounted net and tax summed across its lines
- **THEN** the default policy SHALL round its final gross to the nearest CHF 0.05 and show any signed adjustment between tax and gross in the editor, detail and PDF
- **AND** directory totals and settlement SHALL use that final gross, other currencies SHALL retain their minor-unit precision, and previously issued offers SHALL preserve the original amount in each generated PDF until reissued

#### Scenario: Generating a customer PDF on demand

- **WHEN** staff preview, download or send an issued offer or invoice
- **THEN** offers SHALL read the current customer name and address; invoices SHALL retain their issued recipient, monetary totals and payment metadata. Rendering SHALL use the issued commercial terms, sender and rounding rules
- **AND** Send SHALL use the email from the same recipient snapshot used for the attachment and record delivery only after transport acceptance
- **AND** viewing, issuing, editing or settling a document SHALL perform no PDF generation

#### Scenario: Validating large commercial documents

- **WHEN** an offer or invoice contains more than 200 valid lines
- **THEN** creation, editing and issuance SHALL retain every line while limiting normalized serialized line content to 2,000,000 UTF-8 bytes
- **AND** existing per-field limits SHALL still apply and oversized content SHALL be rejected before persistence

#### Scenario: Rendering extended Latin names

- **WHEN** an Accounting offer, invoice or Swiss QR payment sheet contains names with characters accepted by the Swiss QR address validator
- **THEN** the commercial document, receipt and payment part SHALL preserve those characters in readable text
- **AND** regular and bold embedded fonts with their redistribution license SHALL travel through named installation and production bundling without runtime font downloads
- **AND** the QR payload and issued monetary snapshot SHALL remain unchanged

#### Scenario: Rendering long commercial documents

- **WHEN** an issued offer or invoice spans multiple pages, including long line descriptions or notes
- **THEN** its PDF SHALL retain every line and the complete text without placing text outside page bounds
- **AND** each commercial page SHALL show its page number and total page count
- **AND** an installed Swiss QR payment sheet SHALL follow the complete invoice

#### Scenario: Converting an accepted offer

- **WHEN** staff create an invoice directly or from an accepted offer
- **THEN** creation SHALL allocate a permanent INV reference, use the host's local date and default the editable due date to 30 calendar days later
- **AND** conversion SHALL copy the accepted terms and currency and return one linked invoice across retries and concurrent requests. Later document edits SHALL be independent.

#### Scenario: Switching invoice detail sections

- **WHEN** staff open an invoice detail
- **THEN** Line items SHALL be the default section and Payments SHALL become available after issuance
- **AND** selecting Payments SHALL show the payment ledger in place of line details while retaining the invoice header, financial summary and Actions sidebar

#### Scenario: Collecting and correcting an invoice

- **WHEN** staff record, edit or remove a dated payment on an issued invoice
- **THEN** the service SHALL authorize and version-check the operation and recalculate the outstanding balance and the Open, Partially paid or Paid status
- **AND** it SHALL reject overpayment and invoice edits below the amount received, and the overdue filter SHALL include positive outstanding balances after the due date
- **AND** the Settled action SHALL record one payment dated today for the remaining balance of an issued invoice when the actor can add payments

#### Scenario: Correcting, sending or deleting an issued invoice

- **WHEN** staff save an edit to an issued invoice
- **THEN** the service SHALL preserve the number and payments, record the revised commercial terms and clear its delivery receipt. Staff SHALL explicitly send the new revision.
- **AND** a rendering or delivery failure SHALL leave the revision and receipt intact, and retries SHALL use the current revision's delivery token
- **AND** authorized deletion after confirmation SHALL remove only the selected document and its dependent PDF or payments, release a deleted invoice's offer for future conversion, and preserve an invoice when its offer is deleted

### Requirement: Offers workflow in Accounting

Staff SHALL create, price and issue an offer for a Customers profile. The directory and customer section SHALL reuse one table with controlled search, status, paging and sort. The server SHALL enforce customer ownership, access and write versions.

Offer references SHALL display as `#of-N`, where `N` is the assigned number. The directory SHALL accept the displayed reference in search.

#### Scenario: Offer addresses and letterhead

- **WHEN** staff open an offer detail screen
- **THEN** the sender and recipient address blocks are visible only when printing the detail or viewing the issued PDF
- **AND** the editor, printed detail and PDF address the recipient by company name, falling back to the contact name, followed by postal address lines only
- **AND** the PDF places the issued sender on the left, the current recipient lower on the right and the host’s supplied logo above the sender on the first page

#### Scenario: Offer actions

- **WHEN** staff open an offer with available actions
- **THEN** the detail groups those actions in a right sidebar that defaults open, remembers the user’s choice across offers and stacks above the document on narrow screens
- **AND** the status badge and Actions toggle share a vertical center
- **AND** on wide screens the toolbar remains visible and the sidebar border stays in place while the panel contents scroll beneath their sticky section headings
- **AND** the toggle opens or closes the sidebar immediately, reveals its label with the button width while open and collapses to an accessible icon button while closed
- **AND** closing the sidebar expands the document to full width and preserves unsaved edits
- **AND** pending offers show Accept and Decline with thumb-up and thumb-down icons when the host permits a decision

#### Scenario: Editing an offer in its detail view

- **WHEN** staff with draft permissions open an offer
- **THEN** its title, dates, line fields, notes and terms keep their document presentation until activated for editing
- **AND** hover and keyboard focus reveal the edit and calendar icons and the line remove control, with controls also reachable by touch
- **AND** staff can add a line from the plus button beyond Net, remove lines or reorder them by dragging the position number or pressing Up/Down on the focused number
- **AND** the creation and detail line tables offer Entry and Product from the plus button when a product picker is connected, and add a blank line directly otherwise
- **AND** Product opens a modal listing catalog products as direct choices with truncated descriptions when space is limited, where selecting one adds a line and closes the modal, and dismissing the modal leaves the draft intact
- **AND** row hover or keyboard focus reveals separate Up and Down buttons that move the line one position, with the same buttons available on touch devices
- **AND** local changes update the calculated amounts and reveal Cancel and Save draft. Cancel discards those changes and saving checks the version captured at the first change
- **AND** the Actions card omits the Edit link and requires confirmation for authorized offer deletion

#### Scenario: Preview, download or email an issued offer

- **WHEN** staff open the issued copy and the host provides PDF or delivery controls
- **THEN** the detail places those controls in a PDF section within the same sidebar card as any other offer actions
- **AND** while the host prepares the PDF, Preview, Download and any available Send control stay visible and disabled, with a spinner to the right of the PDF heading
- **AND** when ready, Preview opens the issued PDF, Download generates and saves a fresh PDF and Send uses authorized delivery when available

#### Scenario: Issue and revise

- **WHEN** staff issue a saved draft with priced lines
- **THEN** the offer becomes pending with a new issued revision
- **AND** subsequent edits retain the offer number and preserve the issued copy until reissue
- **AND** staff can accept or decline a pending offer, while reissue restores pending and clears its sent indicator

#### Scenario: Quote a catalog product and send the result

- **WHEN** staff add a product, save the offer and later change the catalog price
- **THEN** the offer keeps the copied terms and its per-line discounted net and rounded tax
- **AND** authorized delivery generates an attachment from the issued terms and current customer profile and sends it to that customer’s current email and records success only after transport acceptance
- **AND** failed delivery remains retryable for that issuance
- **AND** the offer detail shows a Sent badge beside Send in the PDF section only after delivery is recorded

### Requirement: Projects plugin

`@forge/projects` SHALL provide `ProjectsPage`, embeddable `ProjectsList`, creation
and detail pages.
Single-record deletion SHALL follow the target, refresh and focus behavior in
the optimistic mutation isolation requirement.

#### Scenario: Deleting a project with linked time entries

- **WHEN** a host wires the optional Projects–Time Tracking connector and staff open project deletion
- **THEN** the confirmation loads linked time and requires an explicit choice to transfer or permanently delete any linked entries
- **AND** authorized destinations preserve entry metadata, including billability and running timers
- **AND** the server rechecks project access, entry permissions, the reviewed count and destination eligibility
- **AND** the time resolution and project deletion succeed or roll back together
- **AND** projects with zero linked entries can be deleted with the ordinary confirmation

#### Scenario: Integrating project forms and ownership

- **WHEN** a host installs Projects and connects creation or editing
- **THEN** A project SHALL belong to one customer and may have an assignee,
  description and display image supplied by the host. Shared create
  and edit forms SHALL expose only name, status and description and submit only
  those fields. They SHALL NOT render Website URL, Owner or Assignee inputs or
  require people directories to save. The host SHALL resolve and authorize the
  customer relationship during creation and preserve existing metadata on update.
  Site-specific editors SHALL remain in the host. Details and Documents sections SHALL accept
  host destinations and supplied document content through the existing Drive slot. Installing Projects UI SHALL include Customers UI without persistence or uploads.
  Hosts MAY opt into the separate `@forge/projects-storage` companion.
  Draft, Pending, Done and Canceled SHALL use the not-started, pending, success
  and canceled color pairs respectively. New projects default to Draft.

#### Scenario: Changing status through a project badge

- **WHEN** a host provides a project status action
- **THEN** Project status badges in detail summaries and tables SHALL offer the existing
  lifecycle choices through host callbacks. Lists without a status callback SHALL
  remain read-only. Detail pages MAY reuse their existing save callback with saved
  fields and the selected status. Badge updates SHALL preserve unsaved name and
  description fields and synchronize the form status only after success.

#### Scenario: Changing project status without saving a draft

- **WHEN** staff choose a status from a project header or table badge
- **THEN** the badge updates before the host response and competing mutations are disabled
- **AND** success synchronizes the detail form status without saving unrelated draft fields
- **AND** rejection restores the prior badge and retains every draft field with a retryable menu error

#### Scenario: Viewing the project directory

- **WHEN** a host renders the project directory or an embedded project list
- **THEN** the table omits the Website column
- **AND** project detail summaries omit website links and missing-URL placeholders
- **AND** the UI model and labels do not expose a website URL
- **AND** legacy stored URLs remain untouched by this display cleanup

#### Scenario: Viewing projects for one customer

- **WHEN** a host provides a customer-scoped project list
- **THEN** the list includes only that customer's supplied projects and omits a redundant owner column
- **AND** its links preserve the host's customer and project context

#### Scenario: Editing a basic project

- **WHEN** a user opens either shared project form
- **THEN** the editable fields are name, status and description
- **AND** failed saves retain those values without requiring owner or assignee directories

#### Scenario: Saving without changing host metadata

- **WHEN** a host handles the three-field form payload
- **THEN** creation adds an authorized customer relationship from host context
- **AND** updates preserve existing ownership, website URL and assignment unless a separate authorized host action changes them

### Requirement: Drive plugin

`@forge/drive` SHALL provide `DrivePage` and embeddable `DriveBrowser` using a
`DriveClient`.

#### Scenario: Rejecting malformed service requests

- **WHEN** a host passes malformed request data to the server companion
- **THEN** Zod validates the input before its fields reach storage and failures use the plugin's `INVALID` error
- **AND** parsed objects exclude unknown fields while existing authorization and business rules remain enforced
- **AND** optional inputs retain their documented omission semantics

#### Scenario: Refresh the current Drive listing

- **WHEN** a user activates Refresh listing in Drive
- **THEN** the active listing reloads with its current search, sort, and pagination
- **AND** the user stays in the same space or folder

#### Scenario: Integrating the scoped Drive browser

- **WHEN** a host connects the Drive browser to an entity scope
- **THEN** A space SHALL be scoped by host-defined entity type and ID.
  The browser SHALL support folders, sorting, pagination, uploads with progress,
  retry/cancel, downloads, rename and confirmed deletion according to capabilities.
  The browser SHALL combine directory, space and folder navigation into one
  breadcrumb. At the space root, the browser SHALL omit the redundant breadcrumb
  row when neither `backHref` nor `onRenameSpace` is supplied; the sidebar SHALL
  retain the space name and permitted actions. Subfolders, directory return links
  and inline space renaming SHALL retain their breadcrumb row.
  Ancestors SHALL navigate back and clicking the current title SHALL
  enter inline edit mode when renaming is permitted, without an action arrow or
  menu. Keyboard activation SHALL also enter edit mode with the current name
  selected. Enter or leaving the field SHALL save; Escape SHALL discard the draft.
  Pending saves SHALL prevent edits and duplicate submissions, and IME confirmation
  SHALL NOT submit. Folder renames SHALL use the existing
  Drive client and rename capability. Space renaming SHALL require an optional
  host callback, independent of file permissions. The host SHALL validate, authorize
  and persist changes to its record and refresh listing names. Adapters without
  that callback SHALL remain compatible and SHALL NOT offer space renaming.
  Failed renames SHALL retain the inline field and entered name for retry,
  with accessible error feedback that does not move the file table.

#### Scenario: Owning upload state and actions

- **WHEN** the upload queue publishes its state to Drive feedback
- **THEN** the queue SHALL own action eligibility and aggregate loading/completion status
- **AND** feedback SHALL receive presentation data without files, abort controllers or internal lifecycle flags
- **AND** existing retry, cancellation, cleanup, concurrency and toast presentation behavior SHALL remain unchanged

#### Scenario: Reporting upload progress and recovery

- **WHEN** a Drive upload or related asynchronous action is pending or completes
- **THEN** Upload feedback SHALL appear in the browser's fixed toast area without moving
  page content. Each file SHALL retain progress, state and retry/cancel controls.
  Active uploads and failures SHALL stay available until resolved; finished batches
  SHALL dismiss after five seconds, paused while hovered or focused, or on request.
  Asynchronous toast feedback SHALL update in place through loading, success and
  error states. Loading indicators SHALL respect reduced motion. Failed requests
  SHALL retain recovery controls or leave the initiating action available for retry.

#### Scenario: Leaving an upload browser

- **WHEN** a Drive browser with unfinished uploads unmounts
- **THEN** its independently identified batch toast is removed and the existing cancellation behavior runs
- **AND** context-bound Undo controls close with their browser while ordinary confirmations remain in the shared queue

#### Scenario: Connecting scoped Drive storage

- **WHEN** a host connects Drive to entity records and object storage
- **THEN** `@forge/drive-storage` SHALL provide `createDriveStorage`, SQLite metadata,
  private S3-compatible object storage and server-authorized scope access.
  Projects may own spaces; customers reach files through their projects rather
  than a separate customer Drive section. Other features may supply their own scopes.

#### Scenario: Opening another entity's space

- **WHEN** a client requests a Drive space
- **THEN** the host resolves that scope and checks access before listing or mutating files
- **AND** capabilities shown by the browser do not grant server permission

#### Scenario: Navigating within a Drive space

- **WHEN** the host changes the selected folder within the same space
- **THEN** the browser and sidebar SHALL remain mounted, retaining expanded branches and loaded tree pages
- **AND** navigation SHALL load the destination listing without rereading unchanged tree branches
- **AND** mutations and client replacement SHALL still refresh affected listings
- **AND** folder-specific controls SHALL reset, pending uploads SHALL be cancelled, and folder-bound Undo callbacks SHALL remain silent after navigation
- **AND** the host SHALL use its router link adapter and preserve the browser instance for client-side folder navigation

#### Scenario: Embedded root without duplicate context

- **WHEN** a host embeds Drive at its root without a directory return link or space rename callback
- **THEN** no separate root heading is rendered above the sidebar and file table
- **AND** the sidebar root and its permitted actions remain accessible
- **WHEN** a user opens a subfolder
- **THEN** its breadcrumb shows the folder title and a usable link back to the root

#### Scenario: Focusing a single-input dialog

- **WHEN** a user opens a folder creation, rename or duplication dialog using a pointer, touch or keyboard
- **THEN** the editable name field SHALL receive initial focus so typing can begin immediately
- **AND** closing SHALL preserve the existing focus return behavior; deletion confirmations and disabled fields SHALL retain their default focus behavior

#### Scenario: Renaming from the breadcrumb

- **WHEN** an authorized user clicks or keyboard-activates the current title and edits its name
- **THEN** Enter or leaving the field saves and the breadcrumb and subsequent listings show the saved name
- **AND** Escape discards an unsaved draft and returns focus to the title
- **AND** ancestor links remain usable, while a failed save preserves the draft for retry
- **AND** a space without a host rename callback shows no rename action

#### Scenario: Upload feedback

- **WHEN** a user uploads files in a standalone or embedded browser
- **THEN** a fixed toast shows each file's progress and recovery controls without shifting the file table
- **AND** failures remain retryable, large batches scroll, and finished feedback dismisses without removing uploaded files

#### Scenario: Asynchronous operation feedback

- **WHEN** a user downloads a file, undoes trashing or uploads a batch
- **THEN** its toast shows loading feedback and updates in place when the operation settles
- **AND** errors remain recoverable, reduced motion is respected, and file-table content does not shift

#### Scenario: Recovering a Drive listing

- **WHEN** spaces, folder contents, trash, restore destinations or folder-tree pages are reloaded
- **THEN** Drive SHALL retain the last successful listing while pending and disable its mutations and pagination
- **AND** superseded or unmounted reads SHALL NOT update the listing, even if the adapter ignores cancellation
- **WHEN** a read fails
- **THEN** the previous rows or destination options SHALL remain visible with mutations and pagination disabled and Retry available
- **AND** `FORBIDDEN` or `NOT_FOUND` SHALL instead clear the affected listing
- **WHEN** a retry succeeds
- **THEN** Drive SHALL replace table snapshots or append ready folders from a tree cursor page without repeating existing folder IDs, and resume permitted actions
- **AND** tree retries SHALL keep the failed cursor; refreshes and client replacement SHALL restart at the first page and replace retained folders when that read succeeds
- **AND** only accepted successful reads SHALL update the timestamp used to evaluate trash expiry
- **AND** a listing refresh SHALL NOT reset an optimistic mutation that is still pending

#### Scenario: Preparing Drive deletion

- **WHEN** a single-entry or bulk deletion preview is requested
- **THEN** Drive SHALL own its counts and confirmation tokens together and ignore superseded or unmounted preview completions
- **AND** single-entry confirmation SHALL remain available during preparation, await the preview and submit without another confirmation
- **AND** a single-entry conflict SHALL invalidate the token so the next confirmation prepares and submits again; other mutation failures SHALL retain the token for retry
- **AND** bulk deletion SHALL retain its shared Deletion session, refresh only failed entries and require explicit confirmation after refreshed previews
- **AND** host client methods, authorization and trash versus permanent deletion SHALL remain unchanged

### Requirement: Drive folder action menu

Drive folder-tree rows SHALL offer a keyboard- and touch-accessible three-dot menu
with permitted Add > Upload file / Upload folder / Folder, Rename, Duplicate, Download and Move to
trash actions. Actions SHALL target the selected row independently of the open
folder. Labels SHALL remain translatable and theme-aware. Rename and trash SHALL
retain existing validation and confirmation flows.

#### Scenario: Acting on the space root

- **WHEN** a Drive space has a permitted action, including when it has no child folders
- **THEN** its root sidebar row offers the same three-dot menu
- **AND** uploads and folder creation target the root even when another folder or Trash is displayed
- **AND** Rename uses the host's optional space-rename callback and Download archives the complete space
- **AND** space duplication and deletion are omitted because they belong to the host

#### Scenario: Discovering folder actions

- **WHEN** a user browses folders with a mouse
- **THEN** the space-root dots stay visible and child-folder dots appear on row hover or keyboard focus
- **AND** an open menu keeps its dots visible without shifting the folder labels
- **AND** touch devices keep every available folder-menu trigger visible

#### Scenario: Acting on a different folder

- **WHEN** a user opens a folder's tree menu while another folder is displayed
- **THEN** its actions affect the selected folder
- **AND** trashing the open folder or an ancestor offers its parent and authorized Undo
- **AND** Move to trash requires the complete trash integration and never substitutes permanent deletion

#### Scenario: Creating a child folder

- **WHEN** a user chooses Add > Folder on a tree row
- **THEN** the existing creation dialog creates a child of that folder
- **AND** a different open folder never displays the new child during optimistic feedback
- **AND** folder creation remains available with create-folder permission independently of upload permission

### Requirement: Drive folder downloads

Folder downloads SHALL save a ZIP with nested files and empty folders using the
existing authorized reads. The browser SHALL traverse every cursor page, validate
paths, bound memory use and fail without saving a partial ZIP. Download-only
access SHALL suffice without a new client method. Hosts SHALL permit CORS GET
access for signed URLs.

#### Scenario: A folder exceeds browser limits

- **WHEN** the tree exceeds 100 MB of file bytes, 1,000 entries including folders or 100 nested levels
- **THEN** the archive is rejected with a translated limit message and guidance to download smaller subfolders
- **AND** the byte limit covers both declared metadata and actual streamed bytes

#### Scenario: Downloading a folder from another view

- **WHEN** a user with download permission chooses Download on a folder-tree row
- **THEN** the ZIP contains that folder's complete paginated tree, including empty folders
- **AND** the existing download toast reports progress and completion without shifting the table

#### Scenario: Download failure or cancellation

- **WHEN** a read fails, access is revoked, a path is unsafe or a limit is exceeded
- **THEN** no partial ZIP is saved and a translated error allows the user to retry or choose smaller subfolders
- **WHEN** the user leaves the Drive browser during an archive download
- **THEN** active archive reads are cancelled

### Requirement: Drive directory upload

Directory uploads SHALL require upload and folder-creation permissions. The
companion SHALL validate paths and folder depth, preserve subfolders, reuse
matching ready folders and reject file conflicts without overwriting. Each file
SHALL retain its target, path, progress, request identity and retry/cancel behavior.

#### Scenario: Uploading a directory

- **WHEN** a permitted user selects a directory containing nested files
- **THEN** each file retains its relative path inside the selected destination
- **AND** a failed file remains retryable without overwriting or flattening its path
- **AND** unsafe paths and unavailable destinations are rejected by the server
- **AND** the browser picker omits empty directories, while cancellation can leave created folders and completed files

### Requirement: Drive duplication

Duplication SHALL require download, upload and folder-creation permissions. It
SHALL create an independent sibling subtree with fresh entry IDs and a
user-confirmed name atomically. Conflicts, inaccessible IDs and unfinished source
operations SHALL fail without partial copies.

#### Scenario: Duplicating a folder

- **WHEN** a permitted user duplicates a ready folder
- **THEN** its nested entries receive new IDs and the root receives the chosen name
- **AND** renaming or trashing either copy leaves the other unchanged
- **AND** a failed form keeps its entered name for retry

### Requirement: Drive copy storage lifetime

Copies MAY share immutable stored bytes. Permanent deletion SHALL retain bytes
referenced by any other active or trashed entry. All writers and cleanup workers
SHALL adopt reference-aware cleanup before enabling duplication.

#### Scenario: Removing a copy

- **WHEN** either copy is permanently deleted
- **THEN** the surviving copy retains its downloadable bytes
- **AND** a copy in trash remains recoverable until expiry
- **AND** the last permanent removal releases the shared stored bytes

### Requirement: Optional Drive folder operations

`prepareFolderUpload` and `duplicateEntry` SHALL remain optional client methods.
Server authorization SHALL be rechecked under the space lock. Hosts SHALL wire
validated, explicit transport operations. Installation SHALL NOT change a host's
transport, authentication or database automatically.

#### Scenario: An older host adapter

- **WHEN** an adapter omits directory upload, duplication or trash methods
- **THEN** the corresponding menu action is omitted and existing actions continue working
- **AND** UI capabilities never grant server access

### Requirement: Drive upload drop feedback

An upload-enabled Drive browser SHALL highlight its existing file drop area while
files are dragged over it. The overlay SHALL show translated upload guidance,
respect the host theme and retain the table's geometry and upload validation.
Non-file drags and unavailable upload actions SHALL NOT show an upload target.

#### Scenario: Dragging files over the table

- **WHEN** files enter an available upload area
- **THEN** an overlay marks the full drop area and stays visible while crossing its child elements
- **AND** dropping files uses the existing upload queue and folder rejection behavior
- **AND** leaving, dropping, canceling the drag or losing upload availability clears the overlay
- **AND** both themes and narrow layouts retain readable guidance without shifting the table

### Requirement: Drive trash and restoration

The exported Drive Drizzle schema SHALL include trash.
The private Drive recovery module SHALL own Undo, restore attempts and conflict
drafts within the current folder browser, independently of the selected view.

#### Scenario: Enabling trash and recovery capabilities

- **WHEN** a host enables Drive trash or retains a custom adapter without it
- **THEN** Drive SHALL support
  opt-in trash with a 30-day default retention window. Custom adapters without trash
  SHALL remain compatible and
  `deleteEntry` SHALL retain permanent deletion semantics. Trash-enabled browsers
  SHALL use confirmed trash for routine deletion and separately confirmed permanent
  purge. Recovery SHALL require an explicit restore capability; a renamed recovery
  SHALL also require rename permission. Server authorization SHALL remain authoritative.

#### Scenario: Undoing a confirmed trash operation

- **WHEN** a user has just moved a Drive entry to trash
- **THEN** After confirmed trashing, the browser SHALL offer a toast Undo action when restore
  permission is granted. Undo SHALL use the existing authorized restore operation,
  prevent duplicate pending submissions and refresh active/trash listings. Failures
  SHALL remain retryable; location or name conflicts SHALL offer the Trash recovery
  flow without overwriting active files. Permanent deletion SHALL NOT offer Undo.

#### Scenario: Keeping recovery within the current folder browser

- **WHEN** a user changes search, sorting or switches between Files and Trash in the same folder browser
- **THEN** pending recovery SHALL remain active and update the current folder's listings on completion
- **AND** restore conflicts SHALL retain destination/name recovery and failed retries SHALL retain entered choices
- **AND** unconfirmed bulk selections SHALL clear on view changes while confirmed batches retain Deletion session behavior

#### Scenario: Leaving Drive during recovery

- **WHEN** the user changes folders/spaces or the browser unmounts while a deletion or restore is pending
- **THEN** its Undo controls SHALL close and late completions SHALL NOT refresh the departed view, create notifications or reopen recovery
- **AND** already submitted writes MAY finish on their original server
- **AND** replacing only the client within the same browser SHALL preserve recovery, with future Undo and restore retries using the latest client and already submitted writes retaining their original client
- **AND** hosts SHALL still reset Drive when authenticated identity changes

#### Scenario: Retaining and restoring a trash group

- **WHEN** a trashed group is listed, retained or restored
- **THEN** Trash SHALL retain group IDs, descendant relationships, immutable bytes, original
  location and expiry. Trashed groups SHALL remain independent from later deletion
  of their former ancestors. Normal listings, search, downloads and trusted file
  reads SHALL exclude trash. Active names MAY be reused. Restoration SHALL validate
  an available same-space destination and name, expiry and folder depth without
  overwriting existing entries. Unavailable locations or name collisions SHALL offer
  an explicit destination/name recovery flow.

#### Scenario: Guarding trash and expiry cleanup

- **WHEN** Drive validates trashing, permanent purge or expiry maintenance
- **THEN** Trashing SHALL validate the deletion preview and host reference guard and SHALL
  reject unfinished uploads or pending deletion in the affected subtree. Menus
  SHALL reject trashed image references and reads. Trash and pending purge SHALL
  block owning-entity removal. Expiry cleanup SHALL use bounded trusted maintenance
  and durable retries; storage failures SHALL retain recovery metadata until cleanup
  succeeds. Permanent purge SHALL prevent restoration once started.

#### Scenario: Recovering a folder

- **WHEN** an authorized user trashes a folder and restores it before expiry
- **THEN** its IDs, descendants and bytes survive and it returns to its original available folder
- **AND** trash shows its original location and expiry while normal file access excludes it

#### Scenario: Recovering after a location or name conflict

- **WHEN** the original folder is unavailable or an active item now uses the name
- **THEN** recovery refuses to overwrite and offers an available name and same-space folder
- **AND** independently trashed children remain recoverable after their former parent is purged

#### Scenario: Retrying permanent cleanup

- **WHEN** confirmed purge or retention expiry encounters a storage failure
- **THEN** pending metadata survives and a later bounded maintenance pass can finish after restart
- **AND** the pending group cannot be restored or bypass the owning-entity deletion guard

#### Scenario: Protecting in-progress uploads and menu images

- **WHEN** a subtree contains unfinished uploads, pending deletion or a guarded menu image reference
- **THEN** trashing is rejected without removing its files
- **AND** Menus cannot select or read an image already in trash

#### Scenario: Undoing a trash action

- **WHEN** an authorized user activates Undo on the trash confirmation toast
- **THEN** the item returns to its original available location and pending clicks cannot duplicate the operation
- **AND** a failed request remains retryable, while a location or name conflict offers Trash recovery without overwriting files

#### Scenario: Installing Drive

- **WHEN** a host installs Drive
- **THEN** the initial schema supports trash without a separate upgrade
- **AND** transport operations and recovery permission require explicit host adoption, while adapters without trash retain permanent deletion

### Requirement: Readable storage object filenames

Drive, Blogs and employee/custom photos SHALL rebuild
`[asset_name]-[type]-[modifier].[extension]` in unique site/plugin directories.
Hyphens SHALL separate fields; underscores SHALL join words. The first upload
field SHALL supply the asset name; host context SHALL replace the type. Modifiers
except `original` SHALL remain; absent modifiers SHALL stay absent. Uploads SHALL
NOT invent transformations. Fields SHALL use safe lowercase letters, digits and
underscores.

#### Scenario: Recognizing an uploaded object

- **WHEN** an editor uploads `Annual Report.PDF` to a project Drive space
- **THEN** its staging and final object names end in `annual_report-project.pdf`
- **AND** UUID directories prevent same-name uploads from overwriting each other
- **WHEN** a blog upload called `Cover.JPG` contains validated PNG bytes
- **THEN** its object name is `cover-blog.png`

#### Scenario: Preserving an employee photo's source name

- **WHEN** an employee selects `Mia Portrait.JPG` and confirms its WebP crop
- **THEN** the photo callback receives `mia_portrait-employee.webp`
- **AND** the host validates the bytes and applies the same naming rule before storing the object
- **AND** an existing stored photo keeps its original key during later employee edits

#### Scenario: Rebuilding a structured asset name

- **WHEN** `the_corner-logo_mark-white_bg.png` is uploaded to Blogs
- **THEN** the filename becomes `the_corner-blog-white_bg.png`
- **AND** the existing type is replaced rather than appended
- **WHEN** `the_corner-logo.png` is uploaded to a `menu-item` Drive scope
- **THEN** the filename becomes `the_corner-menu_item.png` without a modifier
- **WHEN** `cover-blog-original.jpg` is uploaded again
- **THEN** its name becomes `cover-blog.jpg`

#### Scenario: Selecting the extension

- **WHEN** Drive receives a filename with a usable extension
- **THEN** it preserves that extension in lowercase, otherwise using `.bin`
- **WHEN** Blogs validates PNG, JPEG or WebP bytes
- **THEN** the object uses `.png`, `.jpg` or `.webp` respectively

### Requirement: Compatible storage filename adoption

Stored names SHALL remain immutable across renames, copies and trash/restoration.
Existing unnamed keys and pending uploads SHALL remain usable. Drive adoption
SHALL add nullable persisted storage names before deploying updated writers and
maintenance workers together. Adoption SHALL NOT rename existing objects.

#### Scenario: Preserving legacy objects and shared bytes

- **WHEN** a host adopts readable filenames with existing objects or pending uploads
- **THEN** existing keys remain authoritative for completion, reads and cleanup
- **AND** renaming or duplicating an entry preserves its original object path
- **AND** deletion retains bytes until their last reference is removed

### Requirement: Menus plugin

`@forge/menus` SHALL provide public menus and staff item/taxonomy editors. Its Menu
editor module SHALL own item and taxonomy editing, saved state and unsaved-change
protection independently of the Blog editor, preserving the existing page interfaces.

#### Scenario: Translating menus, categories and dishes

- **WHEN** staff pin the active language
- **THEN** the next language opens and both translations remain editable until unpinned
- **AND** each size has one translated name per language and a single shared price
- **AND** saving includes all translations and reveals any missing required base-language field

#### Scenario: Representing a menu item

- **WHEN** staff create or edit a menu item
- **THEN** it SHALL contain a default price in minor currency units, optional size prices, a category, translated name and description, visibility, sold-out state, order, optional image and reusable allergen/dietary labels

#### Scenario: Reading a public menu

- **WHEN** a visitor views a public menu in the requested locale
- **THEN** missing requested translations SHALL use the base locale for the whole entity
- **AND** the menu SHALL include only visible items
- **AND** sold-out items SHALL remain visible with a pending-colored status at the top right

#### Scenario: Leaving an unsaved menu item

- **WHEN** staff follow the Labels management or Back link with unsaved menu-item changes
- **THEN** the editor offers save, discard and cancel
- **AND** save validates all edited fields and continues only after successful persistence; failed saves retain the draft and dialog for retry
- **AND** invalid input keeps staff in the editor with field errors, while cancel preserves the draft and discard navigates without saving
- **AND** pending saves block both links and dialog dismissal; unchanged or successfully saved items navigate directly

#### Scenario: Browser history leaves an unsaved menu item

- **WHEN** a host router blocks Back or Forward navigation away from a dirty menu editor
- **THEN** the portable editor resolves the blocked transition through its existing save, discard and cancel dialog
- **AND** cancel preserves the editor, URL and draft; discard resumes the original history transition without saving
- **AND** save resumes that transition only after persistence succeeds, while invalid inputs cancel it and failed saves retain the dialog for retry
- **AND** the Menu editor owns the native browser warning while changes or saves are pending, including hosts without a router adapter; confirmed Save or Discard clears that warning before leaving
- **AND** host adapters own SPA interception without adding duplicate unload handlers or synthetic history entries
- **AND** pending saves reject new history transitions until completion; clean editor navigation and same-item folder changes retain normal history behavior

#### Scenario: Browser history leaves an open menu label editor

- **WHEN** a host router blocks Back or Forward while a category or label dialog has unsaved changes
- **THEN** the taxonomy page offers Save, Discard changes and Cancel before unmounting
- **AND** Cancel retains the open editor and its translations, position, label type and icon
- **AND** Save validates and persists before continuing; invalid fields return to the editor and storage errors retain the leave dialog for retry
- **AND** Discard resumes the original transition without saving; closed or clean editors do not prompt
- **AND** pending saves reject new route changes, and native unload warns while the open editor is dirty or pending

#### Scenario: Rejecting malformed service requests

- **WHEN** a host passes malformed request data to the server companion
- **THEN** Zod validates the input before its fields reach storage and failures use the plugin's `INVALID` error
- **AND** parsed objects exclude unknown fields while existing authorization and business rules remain enforced
- **AND** optional inputs retain their documented omission semantics

#### Scenario: Reordering menu items

- **WHEN** staff reorder items using a host-provided reorder method
- **THEN** Staff item editors SHALL omit the display-order input. The item table SHALL offer
  grip handles when the host supplies the optional reorder client method, supporting
  pointer/touch dragging and Up/Down arrow keys. Search SHALL be cleared before
  reordering, and pending saves SHALL prevent additional moves. Item order SHALL
  persist through an authorized atomic operation with complete-list and version
  checks; invalid or stale requests SHALL leave every item unchanged. Reordering
  SHALL change only positions and their versions, preserving item content and
  categories. Failures SHALL be announced and current data reloaded. Public menus
  SHALL retain category ordering and apply the saved item order within each category.
  Hosts without the optional method SHALL retain a usable table without handles.

#### Scenario: Replacing a staff menu item list client

- **WHEN** the host replaces the client supplying the staff item list
- **THEN** previous reads and writes SHALL NOT replace, refresh or report reorder feedback in the new list
- **AND** unconfirmed selections, single-delete dialogs and drag gestures SHALL reset, even when item IDs are reused
- **AND** a confirmed bulk deletion SHALL continue through its original client and retain only failed entries for retry without altering the replacement list
- **AND** loaded rows SHALL remain visible during same-client refresh and failed reads, with further writes disabled until the read succeeds

#### Scenario: Replacing a menu item editor

- **WHEN** the host changes the editor's client or item ID, including creation/edit transitions
- **THEN** the editor SHALL reset its draft, version, validation and pending state without requiring a host-supplied key
- **AND** earlier save completions SHALL NOT update the replacement editor, show feedback or call `onSaved` after replacement or unmount
- **AND** an already submitted write MAY finish on its original server

#### Scenario: Preserving the current menu item draft

- **WHEN** the same client supplies refreshed data for the same item or the user navigates photo folders
- **THEN** the editor SHALL preserve the local draft and its version rather than silently rebasing edits
- **AND** fields SHALL remain editable while a save submits a snapshot, with duplicate submissions disabled
- **AND** success SHALL advance only the accepted version without overwriting later edits; failure SHALL retain the draft and version for retry
- **AND** existing server version checks SHALL continue to reject conflicting writes

#### Scenario: Applying reversible changes in the Menus workspace

- **WHEN** staff toggle menu publication or dish visibility, or remove a category from a menu
- **THEN** the workspace SHALL submit the change without a confirmation dialog, prevent duplicate submissions and report save failures
- **AND** removing a category SHALL preserve its dishes and other menu memberships
- **AND** shared category editing SHALL still require staff to unlock that category before toggling a dish
- **AND** permanent deletion SHALL still require confirmation

#### Scenario: Filtering visible dishes

- **WHEN** a visitor filters a supplied public menu
- **THEN** Public menus SHALL offer allergen exclusion and dietary filters only for labels
  assigned to at least one supplied visible item. The complete translated default
  catalog SHALL remain available to staff in taxonomy and item editors. Labels used
  only by hidden items or not assigned to an item SHALL NOT appear as public filter
  choices. Supplied overrides SHALL NOT introduce unused public choices. A dish SHALL be excluded when it carries
  any selected allergen and SHALL match every selected dietary label. Both groups
  SHALL combine, matching dishes SHALL retain their ordering and sold-out status,
  and categories without matching dishes SHALL be omitted. Choices SHALL remain
  available after filtering. Controls SHALL support keyboard use, host-translated
  labels and both themes; results SHALL be announced with a count or empty message.
  Clearing filters SHALL restore all supplied dishes. New filter label overrides
  SHALL be optional, and the unfiltered menu SHALL remain visible during SSR.

#### Scenario: Navigating menu categories

- **WHEN** a visitor selects or scrolls between menu categories
- **THEN** Public menus SHALL provide sticky category navigation using the supplied category
  names and order. Selecting a category SHALL scroll to its section without hiding
  other matching sections. The current section SHALL be highlighted while scrolling.
  The row SHALL scroll horizontally on narrow screens, support keyboard navigation,
  use host semantic colors and omit categories without matching dishes. Hosts SHALL
  be able to account for a fixed header without editing distributed source.

#### Scenario: Presenting labels and their catalog

- **WHEN** staff or visitors view dish labels and filter choices
- **THEN** Public menus SHALL show ingredient/diet icons and semantic status badges on
  assigned dish labels and filter choices. Vegetarian and Vegan SHALL use success
  green, Gluten SHALL use pending orange, and Milk SHALL use informational blue.
  Visible text SHALL remain and selected filters SHALL retain clear checkbox and
  focus states. Colors SHALL identify labels rather than allergy reaction severity.
  The default catalog SHALL cover the 14 standard allergen groups and common dietary
  options with English, French, German and Italian names. Existing host label IDs
  and custom labels SHALL remain usable. Public allergen and dietary choices SHALL
  sort alphabetically by their displayed names using the current locale, ignoring
  case and accent differences. Custom labels and supplied overrides SHALL follow
  the same alphabetical order rather than their supplied or catalog positions.
  The catalog SHALL NOT infer dish ingredients or dietary claims.

#### Scenario: Refreshing menu categories and labels after a write

- **WHEN** a category or label save or deletion succeeds
- **THEN** one taxonomy lifecycle accepts the canonical result and refreshes both collections
- **AND** loaded rows remain visible and further writes wait for refresh to settle
- **AND** failed reads retain accepted rows with retry, while failed writes retain dialog drafts and confirmations
- **AND** responses from an earlier client session cannot change or refresh the current client's taxonomy

#### Scenario: Creating labels from grouped management

- **WHEN** staff use Create beside Allergens or Dietary preferences
- **THEN** the shared label editor SHALL create a label of that section’s type without asking staff to select a type
- **AND** the saved label SHALL appear in that section

#### Scenario: Editing label icons

- **WHEN** staff create or edit a menu label icon
- **THEN** Staff label lists SHALL display a decorative icon before each name. New and edit
  label dialogs SHALL offer a translated icon selector with a live preview. Saved
  choices SHALL appear consistently in the taxonomy, item editor, public dishes
  and filters without changing badge colors. Automatic SHALL restore the recognized
  preset or generic icon. Failed saves SHALL retain the selected icon for retry.
  The optional label icon SHALL accept only the exported catalog of icon names.
  The storage companion SHALL validate and persist icons; omitted icons on edits
  SHALL preserve the saved choice and explicit null SHALL restore automatic icons.
  An idempotent incremental migration SHALL add a nullable icon column, preserving
  existing labels and saved overrides. Installing source SHALL NOT apply it.

#### Scenario: Choosing default dietary labels

- **WHEN** a host uses or overrides the default dietary catalog
- **THEN** The default dietary catalog SHALL omit gluten-free, dairy-free, lactose-free,
  egg-free, tree-nut-free, peanut-free, soy-free and sesame-free choices to avoid
  repeating the allergen exclusion controls. Distinct dietary choices and supplied
  custom labels SHALL remain available.
  The default dietary catalog SHALL focus on common restaurant choices and omit
  specialized nutrition labels such as Low carb, Keto and Sugar-free, as well as
  Alcohol-free. Hosts SHALL retain the ability to supply those labels explicitly.

#### Scenario: Displaying dish heat

- **WHEN** staff assign a dish spice level or a visitor views that dish
- **THEN** Spiciness SHALL be dish information, independent of dietary labels and filters.
  Spicy SHALL NOT appear in the default dietary catalog. Hosts SHALL be able to
  assign spice levels zero through three in the staff editor and clear a level.
  Public dishes with levels one, two or three SHALL show that number of decorative
  flame icons and visible translated heat text; zero SHALL show no heat badge.
  The default UI text SHALL be English and hosts SHALL be able to override it.

#### Scenario: Persisting dish spice levels

- **WHEN** a host writes or upgrades stored spice levels
- **THEN** The storage companion SHALL persist spice levels and return them with public
  menus. Invalid levels SHALL be rejected by service validation and the database.
  Existing dishes and new items without a supplied level SHALL default to zero.
  Older clients omitting the field during edits SHALL preserve the saved level.
  The storage upgrade SHALL use an incremental, idempotent migration that preserves
  existing data. Installing source SHALL NOT apply migrations, infer heat from
  legacy labels or rewrite host taxonomy.
  Installing source SHALL NOT seed production data automatically.

#### Scenario: Editing and selecting item sizes

- **WHEN** staff configure sizes or a visitor chooses a size
- **THEN** Items SHALL support an optional ordered list of sizes, each with a stable ID,
  translated name and its own minor-unit price. The first size SHALL be the default
  selection and saved default item price. Empty or absent sizes SHALL retain the
  single-price display. The staff editor SHALL support adding, translating, pricing
  and removing sizes, require base-language names and retain drafts on save failure.
  Public menus SHALL show every size and price, support keyboard selection, update
  and announce the selected price, wrap on narrow screens and use host semantic
  colors and translated UI labels. Missing size translations SHALL fall back
  individually to the base locale. Size selection SHALL NOT create orders.

#### Scenario: Persisting and upgrading item sizes

- **WHEN** a host saves size data or upgrades existing items
- **THEN** The storage companion SHALL persist sizes and return localized size prices in
  public menus. Invalid prices, duplicate or empty size IDs, missing base names
  and lists above 20 sizes SHALL be rejected. New items without sizes SHALL default
  to an empty list. Older clients omitting sizes during an edit SHALL preserve the
  saved sizes and their default price; explicit empty lists SHALL clear sizes.
  A separate idempotent incremental migration SHALL add the sizes column without
  losing existing data or resetting saved sizes. Source installation SHALL NOT
  apply database migrations.

#### Scenario: Connecting menu persistence and host configuration

- **WHEN** a host installs the Menus server companion
- **THEN** `@forge/menus-storage` SHALL provide `createMenusService`, Drizzle tables for the
  host-composed schema, using Drive storage for images. Menus business models
  SHALL NOT be registered in Better Auth.
  The host SHALL configure sessions, currency, locales and image routes. Menus
  SHALL NOT provide ordering, payment or checkout. Hidden/visible and unavailable/
  available indicators SHALL use not-started/success and pending/success pairs.

#### Scenario: Moving a menu item

- **WHEN** staff drag an item handle to another row or use Up/Down on its focused handle
- **THEN** the full order saves atomically and survives later reads and server restart
- **AND** the item editor has no display-order input, item content stays intact, and public dishes follow the saved order within their categories

#### Scenario: A conflicting or failed reorder

- **WHEN** an item changed, was added or removed since the table loaded, or storage fails
- **THEN** the entire reorder is rejected without partial position updates
- **AND** the table announces the failure and reloads current items

#### Scenario: Publishing a menu item

- **WHEN** staff make a translated menu item visible
- **THEN** its public name, price, labels and configured image can be rendered
- **AND** marking it sold out keeps it listed with a visible availability status

#### Scenario: Combining allergen and dietary filters

- **WHEN** a guest selects multiple allergens and dietary labels
- **THEN** only dishes without any selected allergen and with every selected dietary label remain
- **AND** matching sold-out dishes retain their status, empty categories disappear, and filter choices remain available

#### Scenario: Empty results and reset

- **WHEN** no dish matches the selected filters
- **THEN** the public menu announces a translated empty result message
- **AND** the guest can clear filters to restore all supplied dishes

#### Scenario: Reusing translated filters

- **WHEN** a host supplies translated dish labels and optional filter UI labels
- **THEN** filter matching uses stable label IDs and the controls show the host labels
- **AND** keyboard interaction and narrow layouts remain usable in both themes

#### Scenario: Navigating a restaurant's categories

- **WHEN** a guest selects a supplied category such as Starters, Tapas or Vegetarian dishes
- **THEN** the page scrolls to its section and keeps the other matching sections rendered
- **AND** the navigation highlights the current section and stays usable on narrow screens in both themes

#### Scenario: Filtering navigation categories

- **WHEN** filters leave a category without matching dishes
- **THEN** its section and navigation link are omitted together
- **AND** clearing filters restores both in their original order

#### Scenario: Changing a label icon

- **WHEN** staff choose and save an icon in the label editor
- **THEN** the label list, item choices, public dishes and filters show it before the name
- **AND** the saved icon survives later reads and server restart; choosing Automatic restores the preset or generic icon

#### Scenario: Scanning menu labels

- **WHEN** a guest views Milk, Gluten or Vegetarian on a dish or in the filters
- **THEN** each label has a recognizable decorative icon and a readable blue, orange or green badge respectively
- **AND** checkbox selection remains distinguishable from the label color in both themes

#### Scenario: Using the default filter catalog

- **WHEN** a host renders a menu
- **THEN** only labels assigned to supplied visible items appear as public allergen and dietary choices
- **AND** choices stay available when guest filters hide dishes and unused overrides do not add public choices

#### Scenario: Keeping the staff catalog

- **WHEN** staff edit an item or its label taxonomy
- **THEN** the complete host catalog remains available, including labels unused by public dishes
- **AND** saving a label on a visible item makes its public filter available while removing its final visible assignment removes that choice

#### Scenario: Keeping existing host labels

- **WHEN** a supplied dish uses a custom ID for a recognized translated label
- **THEN** its filter uses the assigned host ID and replaces its matching default choice
- **AND** custom labels remain visible and no extra label is assigned to the dish

#### Scenario: Simplified default dietary choices

- **WHEN** a host uses the default catalog
- **THEN** the dietary choices omit the eight free-from variants already represented by allergen exclusion
- **AND** the allergen controls and distinct dietary options remain available

#### Scenario: Common restaurant filter defaults

- **WHEN** a host uses the default menu catalog
- **THEN** Low carb, Keto, Sugar-free and Alcohol-free do not appear as default choices
- **AND** common dietary choices, allergen exclusions and supplied custom labels remain available

#### Scenario: Saving dish heat independently

- **WHEN** staff select a dish's heat level and save it
- **THEN** the stored value survives navigation and database restart
- **AND** its public badge has one, two or three flames while dietary matching stays independent

#### Scenario: Clearing or omitting heat

- **WHEN** staff explicitly save zero
- **THEN** the public dish has no heat badge
- **AND** an older client omitting the field preserves the previous saved level

#### Scenario: Upgrading existing menus

- **WHEN** a host applies the incremental spice-level migration
- **THEN** existing dishes receive a zero default without losing data
- **AND** reapplying the migration retains saved heat values and invalid levels are rejected

#### Scenario: Selecting a pizza size

- **WHEN** a guest selects a supplied size such as 30 cm or 40 cm
- **THEN** the menu shows that size's price and announces the change
- **AND** all size prices remain visible and keyboard selection works on narrow screens in both themes

#### Scenario: Editing translated size prices

- **WHEN** staff save sizes with base-language names and individual prices
- **THEN** those sizes persist and appear with the requested names or per-size base-locale fallbacks
- **AND** the first size supplies the default item price, while save failures retain the draft

#### Scenario: Preserving or clearing sizes

- **WHEN** an older client omits sizes during an edit
- **THEN** the saved sizes and default price remain unchanged
- **AND** explicitly saving an empty list restores the single-price behavior

#### Scenario: Upgrading size storage

- **WHEN** a host applies the incremental sizes migration to an existing menu
- **THEN** existing items retain their single prices and receive empty size lists
- **AND** reapplying the migration preserves saved sizes and saved options survive database restart

#### Scenario: Alphabetical filter choices

- **WHEN** a guest views allergen or dietary choices in the current language
- **THEN** each group sorts alphabetically by displayed names with locale-aware comparison
- **AND** accented names, custom labels and supplied overrides follow that order while label IDs, dish order and category navigation remain unchanged

### Requirement: Menu printing

`@forge/menus` SHALL provide an SSR-compatible staff preview and browser printing
for the current visible menu on A4 portrait or A5 landscape paper. Hosts SHALL supply data,
branding, locale, currency, labels and authorized routes. Title and footer edits
SHALL last only for the current session. Printing SHALL NOT mutate catalog data,
save menu records or require storage changes.

#### Scenario: Print the current menu

- **WHEN** staff open the print preview
- **THEN** all visible dishes retain their category and item order, descriptions, all size prices, assigned allergen and dietary labels, spice information and sold-out text
- **AND** hidden dishes, empty categories, dish photos and guest filters are absent
- **AND** existing locale fallback and minor-unit currency behavior apply

#### Scenario: Select paper and print

- **WHEN** staff select A5, edit the title or optional footer and choose Print
- **THEN** the browser receives an isolated A5 landscape document containing the preview content and host branding
- **AND** navigation, staff controls and the host shell are absent
- **AND** the browser dialog supports printing or PDF saving, with natural pagination and no booklet imposition
- **AND** dishes and headings stay together where they fit, allowing an oversized dish to split without clipping

#### Scenario: Reopen or resize the preview

- **WHEN** staff reopen the page
- **THEN** it restores A4 and the supplied title/footer defaults without reading or writing saved presets
- **WHEN** staff use a narrow screen or dark theme
- **THEN** controls remain usable and the paper uses the host's light theme

#### Scenario: Empty menu or failed preparation

- **WHEN** there are no visible dishes
- **THEN** the preview explains the empty state and disables printing
- **WHEN** a required stylesheet, font or supplied logo cannot be prepared
- **THEN** printing reports an error, keeps the entered settings and permits retry
- **AND** successful preparation waits for styles, fonts and the optional logo before opening the dialog

#### Scenario: Untrusted text and repeated attempts

- **WHEN** staff enter markup in the title or footer
- **THEN** the document renders that input as text without executing it
- **WHEN** staff cancel, print again or leave the page
- **THEN** temporary print documents are removed without changing catalog data

#### Scenario: Install in an existing host

- **WHEN** a host updates Menus without supplying the optional print destination
- **THEN** its existing staff and public menu pages continue to work
- **AND** enabling printing requires the host to wire its own guarded route, branding, semantic theme and translated labels
- **AND** direct PDF generation, stored presets and a custom layout editor are not installed

### Requirement: Menu item drag feedback

Dragging a menu item SHALL preview its name, category and insertion edge while
retaining the saved row order. Dropping SHALL immediately apply the previewed
order, save it and revert on rejection. Canceling a drag SHALL clear its feedback
without saving. Keyboard reordering, search and pending controls SHALL remain
available. Feedback SHALL support mouse, touch, both themes and narrow screens.

#### Scenario: Previewing an insertion

- **WHEN** staff drag an item over the top or bottom half of another row
- **THEN** a floating item preview, distinguished source row and insertion line show the proposed move
- **AND** the preview does not intercept pointer hit testing or add duplicate accessible controls
- **AND** dropping immediately moves the item to that position without changing its category
- **AND** rejection restores the saved order and displays the error

#### Scenario: Canceling a previewed move

- **WHEN** staff press Escape, the pointer is canceled, or they drop on the source or outside the table
- **THEN** the drag preview and insertion line disappear
- **AND** no reorder is saved and the original row order remains

### Requirement: Calendar plugin

Calendar SHALL install independently of Reservations and render host-provided
events in Year, Month, Week, Day and List views. The host SHALL control the
view, local date, time zone, data and event actions.

#### Scenario: Browsing a schedule

- **WHEN** the host supplies dated events
- **THEN** Week and Day show timed events and List shows the supplied rows independently of date
- **AND** Month and Year count intersecting local dates with exclusive ends, or just the start date when requested
- **AND** selecting a year cell requests Day and selecting an event returns the host event when a handler is supplied

### Requirement: Reservations plugin

`@forge/reservations` SHALL provide public booking, private guest management,
staff year/month/week/day calendars, a paginated all-date list, a dedicated staff
creation page and settings. Hosts SHALL control public booking exposure.
Appointment creation SHALL support optional month
availability batching for guest and staff clients, retaining daily fallback for
existing host adapters and separate selected-day slot reads.

#### Scenario: Using the configured booking mode

- **WHEN** guests or staff use a Reservations installation
- **THEN** A host installation SHALL
  choose appointments or stays. Services define policies, resources supply capacity,
  and reservations occupy one resource for the full buffered interval. Stays SHALL
  use arrival/departure dates, allowed arrival times, configured checkout and local
  night counts. Selecting a date before arrival while editing departure SHALL switch
  to arrival selection and preserve departure. Appointments SHALL use fixed duration
  and working hours.
  Staff calendars SHALL support host-controlled resource, service and status filters.
  List SHALL be the initial staff view on desktop and mobile. Month SHALL reuse the
  public date picker with reservation counts and a selected-date list.
  The all-date List SHALL replace Agenda with shared pagination and authenticated, bounded server reads.
  The showroom SHALL persist non-default filters, view, date and list page in the URL and remove defaults.

#### Scenario: Integrating reservation persistence

- **WHEN** a host installs the Reservations server companion
- **THEN** `@forge/reservations-storage` SHALL provide `createReservationsService` with
  SQLite persistence, transactional conflict checks, idempotency, version checks,
  private management links and durable notification jobs. Its server exports SHALL include
  `deriveManagementSecret` for deriving a reservation key from an existing host secret
  without an additional environment variable. The host SHALL own email
  delivery, transport and staff authorization. The detailed
  [Reservations contract](../reservations/spec.md) SHALL remain authoritative for
  scheduling, policy snapshots, closures, cancellation, approval and mode compatibility.
  Payments, pricing, guest capacity, recurring bookings and clinical records are
  outside the plugin's current contract.

#### Scenario: Booking a stay

- **WHEN** a guest selects an arrival time and departure date in a stay installation
- **THEN** the server derives checkout and reserves one eligible resource for the entire buffered stay
- **AND** receipts, management and staff details show the same status and endpoints

### Requirement: Mailing service plugin

`@forge/mailing` SHALL provide a reusable React Email JSX template and an
asynchronous renderer returning HTML and matching plain text. Its registry item
SHALL declare React Email. Hosts SHALL own branding, copy, recipients and URLs.
Mailing SHALL NOT add campaigns, subscribers, routes, credentials, migrations
or a queue. Installation SHALL NOT send mail.

#### Scenario: A host renders translated reservation mail

- **WHEN** the host supplies its brand, translated copy and calendar URL
- **THEN** HTML and plain text contain the same reservation details and destination
- **AND** the caller awaits rendering before sending the message

### Requirement: Safe mailing content

Mailing SHALL escape text and reject link or image URLs unless they are absolute
HTTP(S) URLs without credentials. Templates SHALL include preview text, a readable
heading, optional details and a clear action. They SHALL remain usable at narrow
widths without an external stylesheet or downloaded font.

#### Scenario: Untrusted text and unsafe destinations

- **WHEN** a guest name contains markup
- **THEN** the email displays it as text
- **WHEN** an action or image uses an unsafe scheme or relative URL
- **THEN** rendering fails before delivery

### Requirement: Separate mailing transport

The renderer SHALL NOT import server transport. A separate server entrypoint
SHALL accept host credentials, forward a stable notification ID for provider
idempotency, bound request duration and reject failed delivery. The caller SHALL
retain retry policy, authorization and safe public error handling.

#### Scenario: Delivery fails and is retried

- **WHEN** the provider fails or times out
- **THEN** the caller receives failure and retains its retry policy
- **AND** retrying the notification preserves its provider idempotency key

### Requirement: Mailing integration compatibility

Reservations' server companion SHALL declare Mailing for default notification
HTML/text. It SHALL await rendering and synchronous or asynchronous host formatters
before delivery. Rendering failures SHALL follow its existing retry policy.
Authentication hosts MAY use Mailing without changing token or account-enumeration
policy. Subject/text-only formatters SHALL remain supported without default HTML.

#### Scenario: An existing formatter supplies only plain text

- **WHEN** a reservation host returns subject and text without HTML
- **THEN** the old callback remains valid and no default HTML overrides its content

#### Scenario: Asynchronous formatting fails

- **WHEN** a host formatter rejects its promise
- **THEN** no message is sent and the notification remains retryable
- **AND** a successful retry keeps the original notification ID

### Requirement: Maintain plugin documentation

Adding or materially changing a plugin SHALL update this capability's definition
or module requirement, its registry integration guide, manifest and showroom as
applicable. Guides SHALL identify exports, dependencies, optional companions,
authorization, migrations, host responsibilities and exclusions. Exact file lists
and dependency versions SHALL remain owned by the registry manifest and package
files rather than copied into this spec.

#### Scenario: Adding a new plugin

- **WHEN** Forge introduces another optional application feature
- **THEN** this spec explains its purpose and observable capabilities
- **AND** readers can find its guide and showroom entry from the registry

### Requirement: Plugin table selection and bulk deletion

Deletable plugin record tables SHALL provide row checkboxes, mixed-state select-all
and a confirmed bulk delete action for eligible rows on the current filtered page.
Selection SHALL clear on scope changes. Existing host callbacks, authorization,
preview checks and deletion restrictions SHALL remain authoritative. Failed rows
SHALL remain available for explicit retry without resubmitting successes.

#### Scenario: Select rows in a plugin table

- **WHEN** a user selects some, all or none of the eligible rows
- **THEN** the header checkbox exposes mixed, checked or unchecked state
- **AND** a translated, tooltip-backed delete action stays visible and is disabled with neutral pagination colors for an empty selection
- **AND** keyboard use and desktop/mobile layouts work in light and dark themes

#### Scenario: Confirm a batch and recover from rejection

- **WHEN** deletion is confirmed in Customers, Projects, Employees, Blogs or Menus
- **THEN** existing callbacks run once per selected record and pending controls prevent duplicates
- **AND** rows disappear optimistically and reappear on rejection
- **AND** confirmation retains only failed names and stable Blog request IDs for retry
- **AND** employee self-deletion and Menu linked-file restrictions still apply

#### Scenario: Delete Drive entries

- **WHEN** selected file or trash entries are submitted for deletion
- **THEN** server previews and tokens are obtained for every entry before confirmation
- **AND** failed preparation blocks deletion and offers retry
- **AND** partial failure refreshes previews before another explicit confirmation
- **AND** trash, permanent deletion and Undo retain their existing behavior

#### Scenario: Move between result scopes

- **WHEN** the filter, page, folder or resource changes
- **THEN** the new scope starts without selected rows and unavailable rows are pruned
- **AND** an unconfirmed deletion session is canceled, including any preview still loading
- **AND** a late preview cannot restore confirmation or replace a newer session's Drive tokens
- **AND** a previously confirmed batch may finish across an automatic host page reset
- **AND** failures after that reset remain retryable using the original callback context and request IDs
- **AND** unmounting the control stops later calls while server authorization guards each operation
- **AND** tables without a row deletion operation do not gain a bulk action

### Requirement: Typed plugin persistence

Persistent plugins SHALL use schema-backed Drizzle queries and inferred database
types. Transaction callbacks SHALL accept typed host queries. SQLite write transactions SHALL take the writer lock before reading mutable state.
Shared lock rows SHALL be inserted if absent and retained.
Drive traversal and subtree mutations SHALL be batched under their existing scope lock. Menus image writes
and Drive mutations SHALL share the same scope lock.

#### Scenario: Competing mutations

- **WHEN** two writers target the same existing lock scope
- **THEN** only one SQLite transaction holds the writer lock at a time
- **AND** rollback releases the lock without deleting its durable row
- **AND** folder checks, publication conflicts, booking collisions and notification leases retain their guarantees

#### Scenario: Adopting SQLite

- **WHEN** a host moves from PostgreSQL to SQLite
- **THEN** it stops old writers and workers before backfilling and validating the new schema
- **AND** it never runs the old and new database writers concurrently

#### Scenario: Mutating a wide Drive folder

- **WHEN** a subtree spans multiple database batches
- **THEN** traversal and trash/delete predicates remain bounded under the same scope lock
- **AND** any failed mutation batch rolls back the complete state change while preserving preview and deletion guards

### Requirement: Customer identity and profile transactions

`@forge/customers-storage` SHALL export schema and service factories using the
host's actual Better Auth user table. A one-to-one profile SHALL distinguish
customers using existing admin/user roles. Identity mutations and profile writes
SHALL share a host-supplied transaction-bound Better Auth adapter. Invitations
SHALL be delivered after commit; delivery failure SHALL leave a retryable account.

#### Scenario: Creating an account-backed customer

- **WHEN** an authorized host creates a customer with a valid unused email
- **THEN** the identity and profile commit together without an assigned password
- **AND** the host issues an expiring single-use invitation after commit
- **AND** duplicate emails fail without attaching an existing account

#### Scenario: Rolling back customer changes

- **WHEN** a profile write or transaction fails
- **THEN** identity writes and auth hooks roll back with it
- **AND** creation sends no invitation and leaves no orphan identity

#### Scenario: A customer shares an auth role with employees

- **WHEN** an employee adapter encounters an account with a customer profile
- **THEN** it excludes that account before employee counts and pagination and rejects it as an employee actor or mutation target
- **AND** host route guards distinguish customer membership from employee access even when accounts share an auth role

#### Scenario: Recovering a lost invitation response

- **WHEN** creation commits but delivery fails or the process stops before sending the invitation
- **THEN** the customer remains discoverable by email and an administrator can explicitly resend
- **AND** retrying creation rejects the duplicate email; guaranteed eventual delivery requires a host-owned outbox

#### Scenario: Editing contact fields with an outstanding invitation

- **WHEN** only company, phone or address fields change
- **THEN** the identity and invitation token remain unchanged
- **AND** actual identity changes continue through Better Auth and its security hooks

### Requirement: Customer-owned project persistence

`@forge/projects-storage` SHALL export schema and service factories for name,
status, description and a required customer relationship. Hosts SHALL authorize
ownership. Edits SHALL preserve ownership and host metadata. Foreign keys SHALL
restrict customer and account deletion while projects remain. Routing,
impersonation, invitations and external integrations SHALL remain host-owned.

#### Scenario: Editing a customer's project

- **WHEN** an authorized actor submits the shared form
- **THEN** only name, status and description change
- **AND** supplied ownership and host metadata cannot overwrite persisted values

#### Scenario: Removing a customer with projects

- **WHEN** a host attempts customer or account deletion while projects refer to it
- **THEN** the database rejects deletion and the transaction preserves the account and profile

### Requirement: Bounded customer and project directories

Customer and project storage lists SHALL accept validated search, page-size and
cursor inputs and return bounded pages. Each returned record SHALL pass host
authorization. The services SHALL NOT scan every record to fill an authorized page
or expose an unfiltered total. Host adapters SHALL preserve URL-owned page state.

#### Scenario: Paging through restricted records

- **WHEN** a page contains candidates the actor cannot read
- **THEN** the result excludes those candidates and bounds authorization checks to that page
- **AND** an empty page may retain a next cursor so the host can continue without loading the whole directory

#### Scenario: Invalid or changed page context

- **WHEN** the host receives an invalid cursor or page size
- **THEN** the service rejects it without performing an unbounded query
- **AND** the host resets paging when search, ownership scope or mutations change the result set

### Requirement: Dialog close controls

Every plugin dialog SHALL display an X close control at the top right, with a
translated accessible name, matching icon tooltip, visible keyboard focus and a
usable mobile target. It SHALL follow existing dismissal and pending guards.

#### Scenario: Dismissing a dialog on a narrow screen

- **WHEN** a user opens a form, confirmation or informational dialog
- **THEN** its close icon is visible beside the title without overlap
- **AND** activating it uses the same safe dismissal as the existing cancel action
- **AND** operations that already prevent dismissal also disable the close icon

#### Scenario: Scrolling a long dialog

- **WHEN** dialog content exceeds the available viewport height
- **THEN** the title and close control remain visible at the top and bottom actions remain visible at the bottom
- **AND** bottom actions are fully visible before scrolling even when preceding content fills a short viewport
- **AND** sticky headers and action bars use the [sticky surface treatment](../../../DESIGN.md#sticky-surfaces) so their controls stay legible as content scrolls beneath them
- **AND** fields remain reachable with keyboard and pointer input, actions wrap on narrow screens, and existing submit and pending behavior is preserved

### Requirement: Optional connectors

Connectors SHALL install independently with complete dependencies under
`@components/connectors/{name}`. Base plugins SHALL NOT depend on their connectors.
Host adapters SHALL retain credentials, routes, authorization and database configuration.
Connectors MAY supply reusable persistence implementations and schema factories.
Server implementations SHALL use separate server-only entrypoints and items.

#### Scenario: Discovering and installing a connector

- **WHEN** a developer browses the showroom's Connector category or searches for an adapter
- **THEN** Customers–Bexio and Projects–Drive appear with working mock examples
- **AND** each example explains its adapter interfaces and installation
- **AND** installation neither activates provider access nor applies migrations

### Requirement: Customers–Bexio connector

The connector SHALL support person and optional company links, contact creation,
manual and post-save sync, bulk/reviewed import and local unlinking. Server actions
SHALL validate inputs and authorize the host actor before data access. Writes
SHALL use host locks. The server companion SHALL supply unique person-link
storage and transactional account provisioning.

#### Scenario: Recovering from an incomplete push

- **WHEN** a remote ID or person update succeeds before another request fails
- **THEN** the completed ID or agreed email is saved before continuing
- **AND** links remain available for explicit retry without repeating contact creation
- **AND** uncertain creation is resolved by searching and linking an existing contact

#### Scenario: Reviewing a remote contact import

- **WHEN** staff confirm a preview
- **THEN** the connector refetches and checks selected IDs, emails and reviewed values
- **AND** the host atomically validates the expected local email and account rules
- **AND** changed previews or identity collisions reject without reassigning an account

#### Scenario: Synchronizing a committed save automatically

- **WHEN** the host calls `syncSavedCustomer` after committing a customer save
- **THEN** the connector runs its guarded push once and returns a safe warning on failure
- **AND** the saved customer and existing links remain available for explicit retry
- **AND** no initial remote contact is provisioned for an unlinked customer

#### Scenario: Importing all Bexio contacts

- **WHEN** an authorized actor requests bulk import
- **THEN** one installation lock excludes every other connector writer before contacts are read
- **AND** existing links, exact email matches and new customers are processed in that order
- **AND** ambiguous identities and existing login-email changes require review
- **AND** successful records survive partial failures and retries do not recreate them
- **AND** the result and showcase expose counts and record issues

#### Scenario: Concurrent person links

- **WHEN** different customers attempt to claim the same Bexio person in one installation
- **THEN** the shipped database constraint allows only one link, including direct database writes
- **AND** a rejected replacement preserves the previous link
- **AND** null person IDs, shared companies and separate installations remain supported

#### Scenario: Recovering customer provisioning

- **WHEN** the shipped provisioner fails between identity and profile creation or before commit
- **THEN** both records roll back through the transaction-bound auth adapter
- **AND** a retry can create a complete customer without an orphan identity
- **AND** after a successful commit but lost response or failed link, a new bulk service reuses the persisted customer
- **AND** unrelated/ambiguous accounts are rejected and invitation failure permits authorized resend

#### Scenario: Keeping customer policies local

- **WHEN** a host installs Customers–Bexio
- **THEN** authentication policy, transaction-bound auth configuration, routing and migrations remain host-owned
- **AND** unlinking or local deletion never deletes a Bexio contact

### Requirement: Projects–Drive connector

The connector SHALL embed Drive with a project scope, retaining the existing
Drive client, capabilities, labels, upload and navigation contracts.

#### Scenario: Viewing project documents

- **WHEN** staff open Documents on a project
- **THEN** its scoped files appear in a gallery with a list alternative and authorized image previews
- **AND** upload permission enables file attachments and recording, reviewing and saving a one-minute audio note
- **AND** download and deletion use the same authorized Drive operations as the full file manager

#### Scenario: Switching projects

- **WHEN** the host changes the supplied project ID
- **THEN** the browser remounts for that project's scope
- **AND** host server authorization still validates the project for every operation
- **AND** no customer file space, storage migration or new schema is introduced

### Requirement: Agents plugin

`@forge/agents` SHALL provide a dedicated staff chat page requiring an operation
selection before starting a conversation. Each private saved conversation SHALL
belong to one authenticated user and one installed or host-defined operation.
Hosts SHALL own credentials, transport, authorization, URL state, object storage
and reviewed project migrations. Hosts MAY supply a custom runtime or opt into
the server companion’s administrator-managed website model connection.

#### Scenario: Selecting an operation and returning to a conversation

- **WHEN** staff select an operation from the new-conversation cards
  and create or reopen a chat
- **THEN** that user's private conversations from all accessible operations remain listed
- **AND** reload and Back/Forward restore operation and conversation selection
- **AND** switching chats preserves drafts and invalidates departed async UI results
- **AND** the first Send creates the chat for the selected operation and submits the message once
- **AND** a new draft defaults to All domains when available, while explicit selections and saved conversations retain their operation
- **AND** one New conversation action opens an unsaved draft and is disabled while already in an unsaved draft
- **AND** explicit file staging preserves the draft and existing private upload/crop behavior
- **AND** the operation cards remain visible only in empty chats, including after reload
- **AND** chat titles carry the plugin icon and a saved conversation retains its operation
- **AND** choosing another operation preserves drafts without modifying saved chats or filtering the history
- **AND** user messages align right with a primary tint and agent replies align left on a neutral surface
- **AND** Settings sits at the trailing edge of the page header, opens a dialog and adds no conversation header
- **AND** the chat fills its sized host container, with a bounded reading column and independently scrolling messages and history
- **AND** mobile users can switch between history and chat without changing the selected chat
- **AND** labels, keyboard controls, both themes and narrow layouts remain usable

#### Scenario: Using All domains in a staff conversation

- **WHEN** a signed-in staff member can use at least one installed tool
- **THEN** the shared service offers All domains unless the host already defines that operation
- **AND** model tool discovery and execution enforce the current source operation and tool permissions
- **AND** saved proposals and result downloads retain their source checks
- **AND** writes still require individual approval and external connections retain their existing scoped operations

#### Scenario: Adding files and web search to a message

- **WHEN** staff open the composer’s plus menu in an available operation
- **THEN** Photos & files opens the local file picker and From Drive opens the installed Forge Drive picker
- **AND** both sources preserve the private staging, crop, retry and attachment limits
- **AND** an operation with a search adapter offers Web Search for the current draft
- **AND** sending searches the submitted text and gives the model the results without forwarding private files to the search provider
- **AND** ordinary messages do not start web searches and retrying a turn reuses its saved results

#### Scenario: Scrolling a wide conversation

- **WHEN** staff use the wheel over either side of a long conversation panel
- **THEN** the conversation scrolls within its sized host container
- **AND** the centered reading column does not reduce the horizontal scroll target
- **AND** the header and composer remain in place without scrolling the surrounding page

#### Scenario: Deleting from private history

- **WHEN** staff select the delete control beside a saved chat
- **THEN** confirmation targets that row without selecting it or adding a delete control to the composer
- **AND** deleting another chat preserves the open conversation and its draft
- **AND** cancellation restores focus to the row; deleting the active chat focuses the new composer
- **AND** running or unresolved operations retain their existing deletion guards and failures remain retryable in confirmation

#### Scenario: OpenAI reasoning and tool round trips

- **WHEN** the website selects an OpenAI text model supporting function tools
- **THEN** its adapter uses Responses without forcing one model's reasoning setting on other models
- **AND** ordered provider output, encrypted reasoning and assistant phases survive reads and reviewed writes without becoming public chat metadata
- **AND** rejected, incomplete or malformed output cannot yield a tool for execution
- **AND** an explicit unsupported-stream rejection can fall back once to a non-streaming response

#### Scenario: Configuring the website model

- **WHEN** an administrator opens Settings from the page header
- **THEN** a dialog offers OpenAI, Anthropic and DeepSeek
- **AND** the administrator supplies an API key, loads account models and saves one model for the website
- **AND** settings reads, model listing, saving and disconnecting require fresh server-side administrator authorization
- **AND** provider keys are encrypted on the server with a key held separately from the database and never returned to the browser or stored in chats, URLs or browser storage
- **AND** hosts can derive the encryption key from an existing random server secret without configuring another secret
- **AND** saving validates the key and model before replacing the previous connection
- **AND** omitting the key retains it only for the same provider
- **AND** subsequent model requests use the saved connection through the existing approval-gated chat service
- **AND** failed updates preserve the saved connection; disconnecting preserves conversations
- **AND** ordinary staff retain chat access without configuration access
- **AND** the showroom accepts only a sample key and never calls a live provider
- **AND** failed showroom model requests explain the sample key and simulated-failure controls without implying a live provider connection

#### Scenario: Assistant describes its configured runtime

- **WHEN** the saved website model connection makes a provider request
- **THEN** trusted instructions identify the configured provider and API model ID without including credentials or guessing the underlying version behind an alias
- **AND** instructions distinguish permission-bound site tools from a general browser, screen access and unsaved form values

#### Scenario: Reply language follows the current site locale by default

- **WHEN** the host supplies the selected page locale with a chat request
- **THEN** the service validates the language tag and includes it in trusted runtime instructions
- **AND** ambiguous greetings, test messages and nonsensical text use that locale as the default
- **AND** a clearly different user language or explicit language request takes precedence
- **AND** prior assistant replies and tool output do not establish the user's preferred language
- **AND** hosts that omit the optional locale retain their existing instructions

#### Scenario: Host-owned reply survives view navigation

- **WHEN** the authenticated host supplies a generation snapshot independently of the selected chat view
- **THEN** changing the displayed operation, conversation or intranet page detaches that view without cancelling the host's generation
- **AND** returning displays the current text and durable outcome, including pending approvals and failures
- **AND** hiding a retained page closes its dialogs, explicit Stop cancels the owner and account changes discard the old owner's state
- **AND** a tab-owned implementation does not claim persistence across reload or browser closure

#### Scenario: Assistant explains configured identity and site access

- **WHEN** chat uses the saved website model connection
- **THEN** trusted runtime instructions identify the configured provider and API model ID without including credentials
- **AND** they distinguish authorized site tools from a general browser, screen access or unsaved forms
- **AND** the assistant does not infer an underlying version behind a provider alias

#### Scenario: Personal assistant settings without model administration

- **WHEN** the host supplies personal assistant connection controls without a model-settings client
- **THEN** the Settings button remains available and opens the external-assistant tab
- **AND** the model tab remains visible but disabled with a localized administrator-only explanation
- **AND** pressing the unavailable tab repeats the explanation through the existing informational notification without selecting the tab or loading model settings
- **AND** the model form does not mount or request provider settings
- **AND** hosts still authorize personal credentials and model administration independently on the server

#### Scenario: Stable history across operations

- **WHEN** staff start, switch or reopen a conversation in any operation
- **THEN** the sidebar combines the user's private chats from all currently accessible operations
- **AND** the most recently updated chats appear first with their plugin icons
- **AND** selecting a chat restores its saved operation and conversation URL
- **AND** selecting an operation does not filter or resize the history
- **AND** current selection, plugin labels and relative date groups identify the saved chats

#### Scenario: Executing plugin actions

- **WHEN** a runtime requests a registered read or mutation
- **THEN** the server validates its input and uses the existing authorized plugin service
- **AND** reads execute directly while each mutation requires its own stored proposal
- **AND** approval displays the exact target, requested changes, attachments and side effects
- **AND** fresh authorization and preview validation precede execution of the stored payload
- **AND** rejection, duplicate requests and repeated approvals cannot repeat a mutation
- **AND** successful actions can link to a record through a host-derived local route
- **AND** result links survive reload and cannot be supplied through approvals or model output
- **AND** uncertain outcomes block further execution until trusted host reconciliation

#### Scenario: Preparing a requested test ticket

- **WHEN** staff explicitly request a fictitious test ticket
- **THEN** tool guidance permits labelled sample title and description and a neutral support type unless specified otherwise
- **AND** optional priority and absent attachments do not require another confirmation
- **AND** the runtime prepares the displayed proposal without executing the business change
- **AND** approval and fresh authorization remain required before creation

#### Scenario: Reporting a missing plugin record

- **WHEN** an authorized read or proposal preparation targets a deleted record
- **THEN** the shared executor preserves the plugin's safe not-found code across chat, MCP and WebMCP
- **AND** unexpected failures hide internal diagnostics, while an uncertain started write still requires reconciliation

#### Scenario: Installing selected integrations

- **WHEN** a host installs Agents
- **THEN** the base UI and server companion do not install every business plugin
- **AND** separately installable server connectors cover Blogs, Employees, Customers,
  Projects, Drive, Menus, Reservations and Supports through their existing service contracts
- **AND** optional conversation tools use the current user's Agents client without exposing provider settings or account security
- **AND** employee administration retains administrator checks and retention adapters
- **AND** Auth owns sessions while Mailing remains behind configured notification actions
- **AND** host-defined workflows use trusted instructions and explicit allowed tools
- **AND** no background workflow runner or workflow builder is introduced

#### Scenario: Handling a private attachment

- **WHEN** staff select a file or approve its use by a plugin
- **THEN** chat files use host-supplied private site/plugin-scoped object storage
- **AND** messages store metadata and stable references, never file bytes or signed URLs
- **AND** file access checks ownership, operation access, size and byte integrity
- **AND** existing image crop and destination-plugin validation remain in force
- **AND** applying a file to a plugin requires individual approval with its final preview
- **AND** failed uploads and chat deletion retain retryable cleanup records

#### Scenario: Recovering from interrupted generation

- **WHEN** generation is stopped, fails, or a view is replaced
- **THEN** submitted messages and available partial output remain saved
- **AND** retry uses server-owned history without accepting forged roles or tool results
- **AND** cancellation does not imply rollback of an already-started approved write
- **AND** stale executing writes are marked unresolved rather than replayed

#### Scenario: Reviewing an action inside a conversation

- **WHEN** an assistant proposes approving a saved chat action
- **THEN** the review shows that action's target, changes and effects
- **AND** changed proposals and lost permissions prevent execution
- **AND** conversation tools retain the connection's read/write scopes for the target operation
- **AND** refreshing externally changed chats preserves unsent drafts

### Requirement: External assistant tools reuse durable Agents execution

The registry SHALL provide optional MCP tools over its shared Agents read,
proposal and execution module, without requiring a model provider. Hosts SHALL
supply verified connection identity, current authorization and explicit installed
operations. Tool scopes SHALL narrow host permissions. The installed business
connectors SHALL retain their service adapters; attachment-dependent operations
SHALL remain unavailable without host-provided private storage. Staging SHALL bind
bytes to the authenticated connection and require a separate reviewed write to
place them in a business plugin. Authorized file reads SHALL return bounded chunks
and reject continuation against a changed file version.

#### Scenario: Transferring a private file

- **WHEN** a permitted connection stages a file and approves its upload proposal
- **THEN** the destination plugin receives the verified bytes once
- **AND** another connection cannot use or discard the staging reference
- **AND** file reads require current destination permissions and a matching version for subsequent chunks

#### Scenario: External proposal execution

- **WHEN** an authorized connection prepares a write and later supplies its identifier and unchanged review
- **THEN** the shared executor checks ownership, current permission and the stored snapshot before applying only the stored input

#### Scenario: Repeated requests through an HTTP proxy

- **WHEN** a client sends MCP requests through a proxy with either a closing or persistent connection
- **THEN** the adapter leaves connection lifetime to the HTTP server
- **AND** a previous response cannot force reuse of a connection the client closed

#### Scenario: Duplicate or interrupted execution

- **WHEN** the external client retries a completed or uncertain action
- **THEN** it receives the saved outcome or reconciliation requirement without replaying the mutation

#### Scenario: Existing intranet conversation

- **WHEN** a host continues to use the existing Agents chat client
- **THEN** its approval UI, durable storage and recovery rules remain compatible and external records are excluded from its conversation list

### Requirement: WebMCP connector

The optional WebMCP connector SHALL expose host-selected page context and installed
Agents operations to a compatible browser assistant, using the current website
session. Hosts SHALL retain authentication, routes, permissions and context
selection. The connector SHALL reuse Agents execution without a model provider.

#### Scenario: Acting on the current page

- **WHEN** an authorized assistant requests context or an installed operation
- **THEN** the host supplies explicit current-page state and the server rechecks current access
- **AND** no credential, arbitrary unsaved form value or account-security action is exposed

#### Scenario: Reviewing a browser request

- **WHEN** a tool proposes a business write
- **THEN** the website presents its stored review before execution
- **AND** stale input, revoked access and another session cannot authorize the write
- **AND** retrying an approved request returns its durable outcome without replaying it

#### Scenario: Staging a private file

- **WHEN** an authorized operation supports private attachments
- **THEN** bounded staging remains isolated to the user and session
- **AND** the eventual plugin upload requires its own reviewed action and integrity check
- **AND** the review identifies the file's name, size and destination from the prepared proposal before approval

#### Scenario: A previous decision returns after navigation

- **WHEN** the context or authenticated client changes while a decision is pending
- **THEN** that decision's success or failure cannot replace or disable a newer review
- **AND** an already approved write retains its durable outcome without refreshing the departed context

#### Scenario: Refreshing a completed browser action

- **WHEN** a decision succeeds or requires reconciliation in the current context
- **THEN** the host receives the affected operation ID to refresh that operation's data
- **AND** existing callbacks that ignore the operation ID remain compatible

#### Scenario: Leaving or using an unsupported page

- **WHEN** the page context is replaced or the integration unmounts
- **THEN** its tools are removed and unapproved reviews are cancelled
- **AND** cancellation does not promise rollback of an approved write
- **WHEN** the browser has no WebMCP API
- **THEN** the ordinary website remains usable

### Requirement: Supports–GitHub connector

`supports-github` and `supports-github-server` SHALL connect one site's Supports
to one host-configured private GitHub repository using a Support-only GitHub App.
Core Supports SHALL acquire no provider fields or dependency. The host SHALL own
credentials, staff authorization, routes, migrations, schedules and monitoring.
The [integration and recovery guide](../../../docs/supports-github.md) defines the
server methods, persistence, installation and production acceptance boundaries.

#### Scenario: Sharing the Support App

- **WHEN** several customer repositories use the same App
- **THEN** each site's access token is restricted to its configured repository
- **AND** the App is reserved for the Support bridge within each repository so status echoes remain identifiable
- **AND** each host retains its installation/repository checks and separate webhook secret

#### Scenario: Creating and exporting discussions

- **WHEN** staff create a ticket after the host installs the mutation hook
- **THEN** a durable job automatically creates an issue after private identity/access verification
- **AND** unrelated GitHub issues remain outside Supports
- **WHEN** authorized staff confirm Send to GitHub for an existing ticket
- **THEN** the original description, complete saved discussion, author attribution and current status export exactly once, including concurrent replies
- **AND** installation itself exports no old ticket and creates no repository

#### Scenario: Sending a ticket after an outage

- **WHEN** the first delivery fails and the connector knows the issue was not created
- **THEN** the ticket and later replies remain saved locally, including after the connection recovers and the worker runs again
- **WHEN** authorized staff select **Send to GitHub**
- **THEN** the existing job resumes and delivers one issue and its queued replies in order
- **AND** an uncertain write remains subject to marker reconciliation and guarded recovery

#### Scenario: Retrying the Pending queue

- **WHEN** authorized staff manually refresh the Support queue
- **THEN** the connector retries every eligible unsent ticket across pages and filters using the existing job and receipt checks
- **AND** one failure does not stop other retries and failed tickets remain available for retry
- **AND** linked tickets, tickets without read or comment permission and historical tickets awaiting export confirmation are skipped
- **AND** automatic queue entry never initiates outbound delivery

#### Scenario: Retrying an unsent discussion

- **WHEN** an authorized viewer opens the queue or discussion before an issue is confirmed
- **THEN** the host can display a gray Pending badge and staff can use it to send or check delivery
- **AND** a failed attempt shows a disconnected icon and an error toast
- **AND** image access guidance appears only alongside actual attachments
- **WHEN** a create or comment acknowledgement is lost
- **THEN** a matching receipt from the configured App confirms the write and retry cannot duplicate it

#### Scenario: Request-driven delivery

- **WHEN** a host sends a ticket after its local transaction commits
- **THEN** only that ticket’s eligible outbound jobs run, preserving receipts and queued order
- **WHEN** the host enables immediate webhook processing or staff refresh the discussion
- **THEN** accepted remote activity can appear without waiting for scheduled processing, and refreshing a discussion never sends queued outbound writes

#### Scenario: Mapping ticket metadata

- **WHEN** a host configures its organization's issue types and Priority field
- **THEN** delivery assigns its native issue type once and synchronizes priority on creation, subsequent edits and clearing
- **AND** later GitHub type changes and unrelated issue fields are preserved
- **AND** hosts can use either mapping independently

#### Scenario: Synchronizing replies and status

- **WHEN** new local replies or close/cancel/reopen actions commit
- **THEN** their delivery jobs commit atomically and provider outages preserve local saves
- **WHEN** a correctly signed, validated webhook matches installation and private repository identity
- **THEN** accepted work persists before acknowledgement and linked comments become visible to all authorized site staff
- **AND** edits/deletions do not rewrite imported history; receipts, provider mappings and App markers suppress duplicates and echoes
- **AND** open maps to open, closed to completed, canceled to not-planned; duplicate/not-planned closures import as canceled
- **AND** a newer confirmed external transition supersedes stale queued intent and requires a fresh staff action; merge closure may precede deployment

#### Scenario: Preserving source content boundaries

- **WHEN** a message includes images, including an image-only reply
- **THEN** filenames and authenticated source links explain that images were not copied
- **AND** no raw HTML, image fetching or signed-URL persistence is introduced
- **AND** active mentions retain normal notification and automation behavior
- **WHEN** an imported reply exceeds 65,536 characters
- **THEN** staff see an explicit failure notice and source link without silent truncation
- **AND** the local composer remains limited to 5,000 characters

#### Scenario: Delayed, uncertain or broken delivery

- **WHEN** scheduled workers process bounded batches or reconcile missed events
- **THEN** ticket leases serialize work, paginated comments advance durably, and failure/backlog results support host monitoring
- **AND** minute/fifteen-minute schedules are defaults rather than outage delivery guarantees
- **WHEN** a creation response or local finalization is lost
- **THEN** marker reconciliation precedes retry; unresolved outcomes remain blocked for guarded operator recovery
- **AND** all authorized staff may export history and retry safe failures, while operator recovery stays outside browser transport
- **WHEN** an issue disappears/transfers, access is lost, visibility becomes public or repository configuration changes
- **THEN** synchronization stops and retains local history and pending work until verified recovery
- **AND** configuration changes never automatically relocate discussions

#### Scenario: Operator removal and demonstration

- **WHEN** an operator removes disclosed content from both systems, stored payloads and pending work
- **THEN** retained source/job tombstones prevent reconciliation or redelivery from restoring it
- **AND** the runbook defines explicit repository migration and uncertain-write recovery
- **WHEN** a visitor opens the Connector showroom
- **THEN** mocked examples demonstrate both directions, historical export, source image links, delayed delivery, failure and blocked recovery with accessible translated controls

### Requirement: Consistent directory frames and section navigation

Full Customers and Projects pages and the standalone Drive space directory SHALL
reuse the shared table page frame. Their embedded lists SHALL retain the enclosing
host frame. Scoped Drive browsers SHALL remain independent of the standalone
directory frame. Registry section links and in-page tab panels SHALL reuse the
Tabs component. Hosts SHALL retain routing, permitted sections and panel state.
Section links SHALL expose their current page or fragment. Panel tabs SHALL
support arrow-key focus, keyboard activation and associated tab panels.

#### Scenario: Opening full directories and narrow sections

- **WHEN** a host opens full customer, project or Drive space directories at the same viewport
- **THEN** their default maximum width and gutters match the shared table frame
- **AND** long customer names truncate to one line without stretching the directory
- **AND** section navigation scrolls within a narrow page with visible keyboard focus

#### Scenario: Embedding a scoped Drive browser

- **WHEN** a host embeds `DriveBrowser` within an existing page or section
- **THEN** the standalone Drive directory frame is not added around that browser

### Requirement: Independent PDF reading

`@forge/pdf-preview` SHALL render host-authorized PDF bytes with a local worker,
without relying on the browser's native PDF viewer. The host retains document
authorization, downloads, validation, delivery and dialog focus management.

#### Scenario: Reading a document continuously

- **WHEN** a reader scrolls or uses the keyboard to read a multipage PDF
- **THEN** all pages belong to one continuous scroll region, the page counter follows the visible page, and navigation arrows scroll to the adjacent page
- **AND** only nearby pages retain full-size canvas buffers, while page sizes preserve the document's layout
- **AND** zoom, translated controls, loading and recoverable error feedback remain available
- **AND** a host can size the reader and its viewport within its existing document dialog without altering the PDF bytes

### Requirement: Exact commercial pricing

Accounting SHALL support exact billable minutes, including zero, visible line discounts and an optional document percentage discount before tax. The calculation SHALL use integer minor units and explicit rounding policies. Issued invoices SHALL preserve their calculated totals independently of later changes to defaults.

#### Scenario: Exact time and global discount

- **WHEN** a host invoices 61 minutes at an hourly price and applies line and document discounts
- **THEN** the net SHALL use 61/60 hours without intermediate decimal-hour rounding, and tax SHALL apply after both discounts
- **AND** zero billable minutes SHALL remain zero and the PDF SHALL distinguish the billed duration and discounts

#### Scenario: Host tax policy

- **WHEN** the selected policy rounds tax per rate to CHF 0.05 on a net of CHF 3158.25 at 8.1 percent
- **THEN** tax SHALL be CHF 255.80 and the payable amount CHF 3414.05
- **AND** documents without this policy SHALL retain their original rounding behavior

#### Scenario: Readable PDF tax and line context

- **WHEN** a host renders an offer or invoice with one tax rate
- **THEN** the PDF SHALL show that rate and its amount in the totals without repeating a tax column on every line
- **AND** documents with different line tax rates SHALL retain the tax column and tax totals grouped by rate
- **AND** the PDF SHALL preserve the primary description, optional section context and additional description lines in that order, with aligned total labels and values and a distinct gross total
- **AND** embedded fonts SHALL preserve extended Latin names on the commercial document and Swiss payment sheet

#### Scenario: Invoice preparation

- **WHEN** a host requests the invoice renderer's explicit draft option
- **THEN** it SHALL use the same commercial layout with a translated draft title and without an issued number
- **AND** rendering alone SHALL neither issue an invoice nor append a payment sheet

### Requirement: Invoice host composition

Accounting SHALL allow host transactions to compose invoice changes with host-owned links and state. External delivery receipts SHALL require authorization and the current issue token. Customers SHALL exist before invoice creation and their identifier type SHALL be preserved.

#### Scenario: Composed delivery receipt

- **WHEN** an authorized host records transport acceptance for the current issued invoice token
- **THEN** the receipt SHALL be idempotent and SHALL not send another message
- **AND** a stale token or unauthorized actor SHALL not alter the receipt

#### Scenario: Customer contact without login

- **WHEN** the host supplies an existing UUID customer contact without a login account
- **THEN** staff SHALL create, issue and list its invoice without creating an authentication identity

### Requirement: Swiss QR invoice capability

The separately installable Swiss QR capability SHALL append a Swiss payment section to an issued CHF invoice. It SHALL validate structured addresses, bounded positive amounts, account checksum and reference/account compatibility. Its payment data SHALL belong to the issued snapshot.

#### Scenario: Valid payment sheet

- **WHEN** an invoice has valid Swiss payment data
- **THEN** the generated PDF SHALL contain a decodable Swiss QR using its issued amount, creditor, debtor and reference with the specified payment-sheet dimensions

#### Scenario: Invalid or changed payment data

- **WHEN** required payment data is missing, non-finite, invalid or incompatible with its account
- **THEN** generation SHALL fail before creating a payable document
- **AND** changing host bank settings after issue SHALL not alter a previously issued invoice

### Requirement: Employee time tracking

Employees SHALL record their own time, with or without a project, using a timer or manually entered start and end times. Customer and internal projects use the existing project identity. The host SHALL authorize staff membership and project access. Admins alone maintain time targets and holiday settings. Time tracking SHALL work independently of Accounting.

#### Scenario: Opening the team time dashboard

- **WHEN** an employee opens Time
- **THEN** Dashboard opens first and shows recent team entries with employee, task, project and elapsed time within the host’s staff and project scope
- **AND** the rolling seven daily totals, current Monday–Sunday chart and activity graph for the current week and preceding eleven use business dates and one cutoff for active timers
- **AND** the current week’s report shows total and billable hours by project and task
- **WHEN** the viewer starts time from a recent entry on a project they may track
- **THEN** a new entry belongs to the viewer and uses that project and task
- **AND** switching an active timer requires confirmation against its reviewed revision, including within one project; cancellation preserves the active timer

#### Scenario: Connecting the browser extension from the tracker

- **WHEN** the tracker opens, returns from pairing or regains focus
- **THEN** it SHALL check the current site's connection without starting a pairing request
- **AND** it SHALL hide the connection button only when a supported extension confirms this site's connection
- **AND** the button SHALL remain available after cancellation, disconnection, revoked site access or an unsupported status check
- **WHEN** a signed-in user chooses **Connect browser extension** on the tracker
- **THEN** the page requests a one-time confirmation from an installed official build and opens that build’s confirmation page in the same tab
- **AND** the user confirms the initiating site in the extension without entering an endpoint or token
- **AND** a missing or incompatible extension leaves the tracker usable and offers the store listing

#### Scenario: Tracking from a browser extension

- **WHEN** a host mounts the Time Tracking storage companion's extension handler
- **THEN** only requests from an allowed extension origin (the Web Store build by default) with a current, eligible employee session can read state or change the timer
- **AND** session authentication checks current employment, rejects impersonation and forwards session renewal or deletion cookies
- **AND** state returns the employee identifier, authorized project choices and their running timer with its revision
- **AND** state advertises project creation only when the host supports it and the employee has permission
- **WHEN** a GitHub issue has no matching project and an authorized employee confirms creating one and starting or switching the timer
- **THEN** the host rechecks permission, repository matches and the reviewed timer revision, and commits project creation and the issue timer together
- **AND** cancellation, an ambiguous match or a rejected write creates no project and preserves the running timer
- **WHEN** a host enables passive status checks and the toolbar checks timer status in the background
- **THEN** the host verifies the current employee without extending the session and returns only whether their timer is running
- **WHEN** the employee starts or switches a timer
- **THEN** the existing timer service checks project access and applies the project’s billable default, including a new entry for a different task on the same project
- **AND** a stop preserves the active entry’s details
- **AND** a changed employee or timer revision rejects the write and requires fresh state

#### Scenario: Discarding a running timer from the extension

- **WHEN** the host supports running-entry deletion and the employee can access the running project
- **THEN** the extension state advertises deletion of the employee’s current entry
- **WHEN** the employee confirms deletion
- **THEN** the service checks ownership, project access and the reviewed running revision under the employee lock and permanently removes that entry regardless of its elapsed time
- **AND** cancellation or a rejected request preserves the entry, and completed entries and other employees’ timers are unaffected

#### Scenario: Recording a task and its billable status

- **WHEN** an employee starts or switches a timer
- **THEN** the tracker and service allow an empty task name and no project, so details can be completed later
- **AND** the dashboard offers quick starts only for named tasks
- **WHEN** an employee stops a timer or saves a manual entry
- **THEN** the task name is optional
- **WHEN** an employee fills out the tracker or manual entry form
- **THEN** they can choose a project from a searchable customer-grouped picker and turn off the preselected Billable toggle for an eligible project
- **AND** the plus button in the Time entries header opens the manual entry dialog, and the edit button on a completed entry opens it with the saved values
- **AND** manual entry uses the timer’s task and project controls and shows an editable `HH:mm:ss - HH:mm:ss` range with accessible names and a calendar for changing dates
- **AND** internal projects start non-billable
- **AND** the timesheet shows the saved details and durations by business day, including after edits and interval splits

#### Scenario: Deleting a completed time entry

- **WHEN** an employee selects Delete on their own completed entry
- **THEN** a destructive confirmation identifies the task, project and full time interval
- **AND** confirmation deletes the entire entry, including portions on other business days, and updates worked time and overtime
- **AND** cancellation preserves it; failure restores the row and keeps error and recovery controls available
- **AND** running entries retain a disabled delete control and read-only lists omit deletion
- **AND** the server checks staff membership, entry ownership, project access and the reviewed revision under the employee lock, rejecting missing, changed or running entries without deleting them

#### Scenario: Switching projects or correcting an overlap

- **WHEN** an employee starts a different project timer
- **THEN** the previous entry ends when the new entry starts, even across concurrent requests
- **WHEN** an employee confirms a manual save after reviewing overlaps
- **THEN** only the overlapping portions of their existing entries are replaced, with both sides preserved if split
- **AND** a conflict changed since review requires a fresh review

#### Scenario: Preserving short time entries

- **WHEN** an employee stops or switches a timer before one minute has elapsed
- **THEN** the exact elapsed interval and metadata are retained
- **WHEN** an employee saves a valid positive manual interval or confirms overlap trimming
- **THEN** short entries and surviving fragments are preserved without a minimum-minute threshold
- **AND** deleting unwanted time remains explicit

#### Scenario: Overtime and vacation

- **WHEN** staff view a selected business week
- **THEN** worked time is clipped to that week and compared with the employee’s normal target or its admin-set weekly override
- **WHEN** an employee requests vacation with dates and a day count
- **THEN** a manager can approve it from the shared pending queue and the employee can see the approved balance on the Vacations page and shared dates on the dedicated Public holidays page
- **AND** approval does not change the weekly target automatically

#### Scenario: Review without email delivery

- GIVEN a host supplies a delivery restriction and a saved intervention with valid recipients
- WHEN the user opens the invitation preview
- THEN the saved content remains visible and Send is disabled with the supplied reason
- AND no delivery is requested

#### Scenario: Navigating Time and managing categories

- **WHEN** a staff member visits Time
- **THEN** dashboard, tracking, vacations and public holidays each have a localized, linkable path under `/time`
- **AND** employees can use their timer above the section links and keep an unfinished timer draft when switching sections
- **AND** previous tracker and holiday bookmarks preserve their context on redirect, and Time Categories bookmarks open the shared category manager in the current language
- **WHEN** a staff member manages shared categories
- **THEN** category management is separate from Time navigation and the shared category editor supports translated names and a two-level hierarchy
- **AND** staff may assign at most one shared category to each time entry and deleting an assigned category requires a replacement

### Requirement: Interventions plugin

Interventions SHALL provide independently installable planning, participants,
notes and invitation-review UI. Hosts SHALL own authorization, persistence,
calendar transport and relationships to other plugins.

### Scenario: Change the intervention lead

- WHEN an editor assigns a lead from a participant badge
- THEN at most one participating employee is marked as lead after save
- AND guests cannot lead, cancelling preserves the saved assignment and no recipient is added.

### Scenario: Organizer and participant delivery

- GIVEN a host provides an organizer for an invitation
- WHEN the user reviews the invitation
- THEN the organizer is identified by name and email independently of the participant lead
- AND delivery status remains on individual participants.

### Scenario: Change the organizer of a sent invitation

- GIVEN the host permits organizer changes
- WHEN a user chooses a different organizer after sending
- THEN confirmation precedes any cancellation
- AND the host cancels the prior event for its original recipients before sending a new UID to current recipients
- AND retrying an interrupted change skips accepted deliveries.

### Scenario: Planning without recording performed work

- GIVEN a scheduled visit with participants
- WHEN its dates or attendees change
- THEN the form records no actual worked minutes
- AND saving creates no external calendar message, invoice line or time-history record.

### Scenario: Save fails or the host revision changed

- WHEN the host rejects a write, including a stale expected revision
- THEN the editor preserves entered values and displays recovery feedback
- AND invitations cannot use that unsaved draft.

### Scenario: Starting a visit with a host-provided location

- GIVEN an authorized location supplied by the host
- WHEN staff create an intervention
- THEN its location starts with that value and remains editable
- AND the default cannot overwrite a draft or an existing intervention, including a cleared location.

### Scenario: Record a contact for access to the site

- WHEN staff add an optional on-site contact under Location
- THEN the visit stores a name with optional phone and email
- AND a host prefill applies only to new visits
- AND saving or clearing a contact leaves participants unchanged
- AND the contact is excluded from invitation recipients, email content and calendar files.

### Scenario: Choosing a participant

- GIVEN an editable intervention
- WHEN staff open the Add participant dialog
- THEN they can search available employees by name or email and choose one
- AND they can enter a guest’s name and email in the dialog if the host supports guests
- AND dismissing the dialog without adding a participant leaves the current mode and draft unchanged
- AND employees appear before guests, preserving the order within each group and the association between guest inputs and their validation errors.

### Scenario: Directory employees and external guests

- GIVEN a host that provides guest IDs and authorizes external participants
- WHEN staff add a guest by name and email alongside employees
- THEN the guest belongs to the visit and receives no account
- AND invalid guest addresses and case-insensitive duplicates are rejected at the affected row
- AND the storage resolver receives directory IDs separately from untrusted guests and must confirm each identity and kind
- AND removing a guest from the draft excludes that address from the next saved invitation.

### Scenario: Create and preview

- GIVEN a host offering invitation review during creation
- WHEN the user chooses Create or submits with Enter
- THEN only the intervention is saved
- WHEN the user chooses Create & preview invitation with addressed participants
- THEN the same save must succeed before review opens for the saved revision
- AND closing the preview retains the record and sends nothing.

### Scenario: Reviewed invitation

- GIVEN a saved intervention and host invitation callback
- WHEN the user reviews recipients, title, location, dates, saved Notes and an optional trusted host link and confirms
- THEN the callback receives the saved ID and revision
- AND the preview identifies external recipients and explains that the calendar shares attendee email addresses and notes with them
- AND the email and calendar description include the reviewed saved Notes and the host-supplied link
- AND unrelated confidential host fields and work durations are excluded
- AND an intervening revision requires a new review before sending
- AND optional links are absolute HTTP(S), bounded to 2048 characters and reject embedded credentials or control characters
- AND a showroom simulation is distinguished from actual delivery.

### Scenario: Editing in the detail

- GIVEN a detail with authorized save and people callbacks
- WHEN staff select a value or choose Edit
- THEN all fields become editable in place, with focus on the selected value or the title for Edit
- AND a single Edit action serves the whole detail, with labels visually distinct from editable values
- AND creation uses the same structure
- AND Save and Cancel return to that detail without a new route or window
- AND unsaved edits retain navigation protection and cannot be sent as invitations.

### Scenario: Readable planned dates and a default duration

- GIVEN a new intervention
- WHEN staff select Start
- THEN End defaults to one elapsed hour later, including a change of day
- AND a manually adjusted End is preserved on subsequent Start changes
- AND editing an existing intervention preserves its saved End
- AND Start and End dates and 24-hour times align in two rows at desktop and mobile widths.

### Scenario: Host-owned email delivery status

- GIVEN per-participant email receipts supplied by the host
- WHEN a receipt matches the participant, email and saved intervention revision
- THEN the UI shows its known queued, sent, delivered or failed status
- AND a receipt for an older revision is labelled as a previous version
- AND missing tracking is not presented as delivery or attendee acceptance
- AND showroom delivery statuses remain explicitly simulated.

### Requirement: Interventions–Mailing connector

The optional connector SHALL encode a validated saved visit as an ICS REQUEST or
CANCEL and provide a plain-text message with a calendar attachment to Mailing. Saving inline SHALL NOT send an invitation. A host providing a sent snapshot SHALL show pending public changes until explicit sending. It SHALL include the
reviewed saved Notes and optional trusted intervention URL, reject unrelated fields
and unsafe calendar identifiers and URLs, preserve the host's persisted
attachment bytes on retry and set a matching MIME method and organizer Reply-To.
The host SHALL own authorization, organizer identity, revisions, recipient snapshots,
durable delivery history and retries. Provider acceptance SHALL NOT be presented
as attendee acceptance or proven delivery. The connector SHALL NOT add calendar
account synchronization or reply tracking.

### Scenario: Organizer personal copy

- GIVEN an organizer who may also be a participant
- WHEN the host requests a personal copy for a new UID
- THEN the connector SHALL omit METHOD, ORGANIZER and ATTENDEE from that copy
- AND guest requests SHALL exclude the calendar organizer from attendees.
- The host SHALL send later organizer updates and removal notices without a calendar attachment.

### Scenario: Remove an attendee

- GIVEN a continuing visit with a removed attendee
- WHEN the host sends a targeted cancellation using the existing UID and a higher sequence
- THEN the calendar contains only removed attendees and omits STATUS
- AND a whole-event cancellation still includes STATUS:CANCELLED.

### Scenario: Optional intervention storage and host integration

- **WHEN** a host installs `@forge/interventions-storage`
- **THEN** it SHALL export the supplied schema, review its migration and provide database, authorization and participant resolution
- **AND** reads SHALL be bounded and updates SHALL reject stale revisions
- **AND** opaque participant IDs SHALL remain owned by the host
- **AND** saving planning SHALL NOT send calendar invitations.

### Requirement: Optional Drive audio transcription

`@forge/drive-transcription` SHALL provide a reusable audio/transcript editor.
`@forge/drive-transcription-server` SHALL persist private transcripts by Drive
entry and authoritative upload version, using the provider configured in Agents.
Drive and Projects SHALL remain usable without installing the connector.

#### Scenario: Explicit paid extraction

- **WHEN** staff open or play an audio file
- **THEN** only authorized cached text and media may be loaded; no provider request is made
- **WHEN** authorized staff explicitly request transcription
- **THEN** bounded private audio bytes are sent server-side to the configured provider
- **AND** credentials, signed storage URLs and provider diagnostics are not exposed
- **AND** unsupported/unconfigured providers report an actionable failure without fallback

#### Scenario: Durable deduplication and recovery

- **WHEN** concurrent callers request the same file/version
- **THEN** a database claim permits only its owner to start a provider call
- **AND** successful text is reused without retranscribing
- **AND** failed or expired work requires an explicit retry that can incur another charge
- **AND** a stale worker cannot start extraction after losing its claim or overwrite newer results

#### Scenario: Correcting and using text

- **WHEN** staff correct a saved transcript
- **THEN** an atomic revision check prevents silently replacing a concurrent correction
- **AND** failed saves preserve editable text and unchanged text cannot be resubmitted
- **AND** file/version/client replacement isolates private state and late responses
- **AND** report insertion, source-use tracking and approval remain host-owned

#### Scenario: Permissions and storage lifetime

- **WHEN** any transcript read, extraction or correction is requested
- **THEN** the host resolves fresh authorization for the exact ready file and scope
- **AND** cached text never bypasses file access and mutations require their own permission
- **AND** revoked access clears private text/media in the editor
- **AND** audio stays in its existing Drive object while text lives in the host database
- **AND** permanent source deletion cascades its transcript rows while trash denies access

#### Scenario: Inline audio playback

- **WHEN** an authorized host requests an audio preview URL from Drive
- **THEN** supported audio formats receive an expiring inline media link with private no-store headers
- **AND** active document formats such as HTML remain rejected for preview
- **AND** the transcript editor offers separate media-link recovery and responsive audio/text columns

### Requirement: Flexible time entry editing

Employees SHALL be able to start a named timer without a project, select one optional shared category in the web timer, and edit metadata inline while a timer runs or after it stops. Hosts SHALL enforce employee and project permissions and preserve reviewed revisions.

#### Scenario: Start now and complete later

- **WHEN** an employee enters only a task name and starts a timer
- **THEN** it preserves the name exactly as entered and starts without a project or categories
- **AND** later metadata edits preserve its identity, start and elapsed time
- **AND** unassigned time is non-billable and appears in authorized reports

#### Scenario: Optimistic edits and recovery

- **WHEN** an employee edits text, project or categories inline
- **THEN** the change is visible while it saves and persists after confirmation and reload
- **AND** a rejected write retains the draft with retry feedback without overwriting newer server data
- **AND** start and stop capture all current fields without requiring Enter first

#### Scenario: Create classification from a picker

- **WHEN** an authorized employee creates a project or category from its picker
- **THEN** the host creates the record and the picker selects the saved identity
- **AND** failed creation retains the entered name and creates no phantom assignment

#### Scenario: One optional category per time entry

- **WHEN** staff select or create a category for a running, manual or completed entry
- **THEN** it replaces the previous selection and Uncategorized clears the assignment
- **AND** storage accepts at most one category and the extension rejects multiple IDs
- **AND** splitting an entry retains its category on both fragments
- **AND** migration keeps the lowest category UUID per entry and discards extra links without changing recorded time

#### Scenario: Durable scoped draft recovery

- **WHEN** an employee reloads after typing or a failed write
- **THEN** their local metadata and incomplete manual-entry drafts are restored for explicit review
- **AND** another employee scope does not load those drafts and storage denial is visible
- **AND** recovery never automatically starts, stops or replays a timer command

#### Scenario: Stopping work in the web tracker

- **WHEN** an employee runs a timer in the web tracker
- **THEN** Stop is the only timer control
- **AND** stopping saves the interval and returns the clock to zero with Start available

#### Scenario: Filtered weekly report and safe export

- **WHEN** an employee filters their authorized week by project, category or billability
- **THEN** the filters survive reload through host URL state and matching entries count once
- **AND** displayed filtered totals and CSV share the same clipped intervals and running cutoff
- **AND** CSV preserves exact durations and text while quoting and neutralizing spreadsheet formulas

### Requirement: Inline browser extension tracking

The extension transport SHALL preserve legacy clients while exposing authenticated inline timer operations and permitted classification creation through an opt-in v2 response.

#### Scenario: Empty start and metadata editing

- **WHEN** an employee starts with empty optional fields
- **THEN** a timer starts without a project, text or categories
- **AND** later inline metadata edits retain its identity/start and exact text with reviewed revisions

#### Scenario: Popup recovery and pause

- **WHEN** a popup closes during typing or a failed write
- **THEN** a per-site/employee draft is restored for review without automatically replaying commands
- **AND** pausing saves work while resuming excludes the break and retains metadata

#### Scenario: Compatible host and permission boundary

- **WHEN** a new or legacy client reads state or mutates a timer
- **THEN** its existing origin, active session, reviewed actor/revision and host permissions remain enforced
- **AND** GitHub scripts cannot retrieve popup recovery drafts or create arbitrary classification
