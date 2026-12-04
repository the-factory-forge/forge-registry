# Registry showroom

## Purpose

Define discovery and preview behavior in the independent registry showroom.
Read `docs/showroom.md` for its layout and development procedures.

## Requirements

### Requirement: Public showroom sitemap

The showroom SHALL serve `/sitemap.xml` as XML and reference it from `/robots.txt`.
Locations SHALL use the page metadata's canonical HTTPS origin and derive from
the homepage and existing example catalog, expanding localized demos to each supported language.

#### Scenario: Discovering the public examples

- **WHEN** a crawler requests the sitemap without a session or locale preference
- **THEN** both endpoints SHALL respond directly with HTTP 200
- **AND** sitemap locations SHALL resolve to canonical, indexable demo pages
- **AND** login previews, sample record details, editor URLs and query parameters SHALL be excluded

### Requirement: Consent-controlled showroom analytics

The root shell SHALL provide the existing CookieBanner and a persistent Cookie
settings action, using a showroom-specific storage key. Only statistics consent
SHALL be offered. The Registry Website GA4 tag SHALL load only after statistics
consent, restore saved choices and disable collection after withdrawal. Loading
failures SHALL NOT interrupt navigation. The host SHALL send one pageview per
visited pathname after consent and route rendering, using the destination page's
title, without query strings, fragments or duplicates.

#### Scenario: Choosing and revising statistics consent

- **WHEN** a visitor has not consented or saves a selection with statistics disabled
- **THEN** the site SHALL NOT load the Google tag
- **WHEN** the visitor accepts statistics
- **THEN** the Registry Website stream SHALL be configured once per document
- **AND** reopening Cookie settings SHALL allow withdrawal and stop collection
- **AND** saved choices SHALL apply on reload and across tabs

#### Scenario: Reviewing the cookie component demo

- **WHEN** a visitor opens `/cookie-banner`
- **THEN** only the simulated banner SHALL render
- **AND** real showroom collection SHALL be disabled on this route
- **AND** entering and leaving the demo SHALL isolate its simulated Google commands
  from the live tag
- **AND** accepting the demo SHALL NOT grant showroom consent

### Requirement: Discoverable showroom examples

New UI items/modules SHALL have working demos using `ShowroomPreview` for sizing,
controls and navigation. The shared `examples` catalog in `src/showroom/examples.ts` SHALL
list composed components, page sections, layouts and plugins, excluding basic
controls, feedback helpers and the shared WebMCP website capability. Their demos and non-visual helpers SHALL be linked
from item guides or parent examples. The shared header owns persisted Light/Dark
selection; font and System controls are excluded.

#### Scenario: Reviewing a new module

- **WHEN** a reviewer opens the showroom homepage
- **THEN** the example appears under All and its category, and its link opens the demo
- **AND** representative interactions and relevant loading, empty and error states work
- **AND** light/dark, narrow layouts and keyboard interaction remain usable

#### Scenario: Reviewing an unlisted capability

- **WHEN** a reviewer browses the showroom catalog or global search
- **THEN** basic controls and feedback helpers, including native selects, icon tooltips and action toasts, and WebMCP do not appear as standalone entries
- **AND** registry installation remains available; WebMCP is demonstrated inside the plugin previews

#### Scenario: Reviewing WebMCP without an AI provider

- **WHEN** a reviewer opens a documented plugin preview in a supported browser
- **THEN** native DevTools can discover and call its tools without an AI provider
- **AND** business writes show the shared approval review and update the sample data only after approval
- **AND** the retired standalone WebMCP demo is no longer routed

#### Scenario: Testing business plugins through native tools

- **WHEN** a reviewer opens a staff preview for Blogs, Customers, Employees, Projects, Drive, Menus, Reservations, Supports or Agents
- **THEN** a compatible browser discovers its installed business tools and current context
- **AND** approved changes update the same sample records used by the ordinary interface
- **AND** rejection, stale reviews and revoked permissions prevent changes
- **AND** public previews expose no staff administration tools, and unsupported browsers retain ordinary controls

#### Scenario: Comparing remote MCP with WebMCP

- **WHEN** a reviewer starts the documented local MCP fixture without an AI provider
- **THEN** an authenticated MCP client can read and review Blogs changes using the shared business connector
- **AND** local Agents settings can create an expiring key, replace or revoke it, and display a bounded test prompt
- **AND** a client can create, read, update and delete its disposable article with stored review before each mutation
- **AND** key management stays development-only and accepts only the configured local showroom origin
- **AND** the guide distinguishes its disposable data from the browser demos and production authentication

#### Scenario: Previewing both Agents connection choices in the public showroom

- **WHEN** a reviewer opens Agents Settings in a production build
- **THEN** External assistant and Model settings tabs remain visible
- **AND** Model settings explains the shared intranet connection and accepts only the sample key `demo`
- **AND** External assistant simulates creating, copying, replacing, expiring and revoking a one-hour token without contacting an MCP endpoint
- **AND** the example URL and token are clearly identified as non-functional examples
- **AND** closing the dialog clears the displayed token while retaining only its expiry in browser-session storage

### Requirement: Barebones mailing examples

Mailing SHALL preview verification, password reset, invitation and email change,
plus reservation request, confirmation, rescheduling, rejection, cancellation and
management-link messages. Samples SHALL use synthetic content without issuing
tokens or sending mail. Customer branding SHALL remain host-owned.

#### Scenario: Opening and navigating a sample

- **WHEN** a reviewer opens `/mailing` or a documented sample link
- **THEN** the default verification or selected sample renders in a sandboxed iframe
- **AND** Account and Reservations are independently collapsible sections with direct links to every example
- **AND** direct links and Back/Forward open the selected sample's section without losing keyboard focus
- **AND** each message identifies its purpose and includes the relevant action and reservation details
- **AND** unknown sample paths return not found
- **AND** the existing verification, password reset and reservation confirmation URLs remain available

#### Scenario: Reviewing the showroom identity

- **WHEN** a reviewer opens a Mailing example in either showroom theme
- **THEN** the email uses The Corner Factory's identity and the showroom's concrete light-theme values
- **AND** no alternative brands or brand selector appear
- **AND** the name, message and action remain readable without the logo or downloaded fonts
- **AND** the distributed renderer and customer brand adapters remain unchanged

#### Scenario: Inspecting plain text

- **WHEN** a reviewer selects the plain-text version
- **THEN** `format=text` records the choice in the URL and the same message and destination appear as text
- **AND** example navigation, reload and Back/Forward preserve that choice
- **AND** missing or invalid format values use HTML

### Requirement: Global registry search

The shared header SHALL expose a search dialog on every showroom page through a
search button, Command+K on macOS and Ctrl+K on Windows/Linux. The dialog SHALL
reuse the homepage catalog. Its transient query SHALL NOT change the underlying
page's URL or form values and SHALL clear when dismissed.

#### Scenario: Matching and displaying search results

- **WHEN** a reviewer enters a search query
- **THEN** the dialog SHALL match all query words case-insensitively against titles, descriptions, categories, tags and keywords
- **AND** results SHALL retain ordinary link behavior and show their title, category and description

#### Scenario: Displaying the search dialog

- **WHEN** a reviewer opens search at any supported screen width
- **THEN** the dialog SHALL use the current theme, fit narrow screens and trap focus
- **AND** results SHALL scroll within a stable frame

#### Scenario: Finding a demo with the keyboard

- **WHEN** a reviewer opens search with either keyboard shortcut
- **THEN** the search input receives focus and an empty-state prompt explains the scope
- **AND** typing updates the result count and matching links, or displays a no-results state
- **AND** arrow keys move between the input and results, Enter opens a result, and Escape closes search and restores focus

#### Scenario: Opening search from a demo

- **WHEN** a reviewer opens and closes search while editing or filtering a demo
- **THEN** the demo's URL, filters and unsaved inputs remain intact
- **AND** choosing a result navigates to its demo and closes search
- **AND** browser Back/Forward retains normal navigation behavior

### Requirement: Toggleable preview settings

Demos with controls or navigation SHALL provide a Settings gear beside the panel title, with an accessible name, tooltip and visible expanded state. With no saved choice, settings SHALL start hidden below 40rem and open otherwise. Toggling SHALL retain control values and remain available when collapsed. Hidden controls SHALL leave layout and keyboard navigation. Demos without settings SHALL omit the toggle.

#### Scenario: Hiding and reopening settings

- **WHEN** a reviewer activates Settings by pointer or keyboard
- **THEN** the panel visibility and button state toggle together
- **AND** reopening preserves selected preview options and demo content
- **AND** the behavior works at narrow and desktop widths in both themes

#### Scenario: Preview layout while settings are hidden

- **WHEN** the reviewer hides the settings panel
- **THEN** the preview uses the available width within its existing width limit
- **AND** only the gear button and its padding remain in the collapsed panel, without a separate toolbar row or covering preview content

#### Scenario: Centering previews beside desktop settings

- **WHEN** the content container has room for a standard or narrow preview centered beside the expanded or collapsed settings column
- **THEN** the preview SHALL center in the whole content container
- **AND** tighter containers SHALL constrain it before the settings column without overlap or horizontal overflow
- **AND** full application previews SHALL keep filling the remaining column

#### Scenario: Collapsed settings on a smartphone

- **WHEN** the reviewer hides settings below 40rem
- **THEN** the gear shares a standard or narrow preview’s first row, including the blog editor’s return link to Posts
- **AND** the separate empty settings row disappears while preview controls remain usable without overlap
- **AND** full application previews retain their full width below the gear, and tablet and desktop placement remain unchanged

#### Scenario: Responsive initial visibility

- **WHEN** a reviewer opens a demo without a saved settings preference on a smartphone below 40rem
- **THEN** settings are collapsed and the gear remains available to open them
- **AND** without a saved choice, opening the demo at 40rem or wider starts with settings expanded
- **AND** a manual override survives reloads until the reviewer restores the initial viewport default
- **AND** changing the viewport after toggling preserves the chosen visibility

### Requirement: Showroom language switching

Localized showroom routes SHALL support English and French. Preview language
controls SHALL switch directly to the other language and name the destination.

#### Scenario: Switching the preview language

- **WHEN** a reviewer activates the preview language toggle by pointer or keyboard
- **THEN** the same demo opens in the other language with its query and hash intact
- **AND** editor navigation guards run before the locale preference is saved

#### Scenario: Viewing a translated public article

- **WHEN** a reviewer opens a public article
- **THEN** the toggle appears only if the other language is published
- **AND** it links to that translation's slug

### Requirement: Unified loading feedback

The showroom SHALL show one shared loading indicator below the navbar for plugin data loading and route navigation. It SHALL appear immediately, remain visible until all activity ends, and hide 300ms later. New activity SHALL cancel a pending hide. The indicator SHALL preserve layout and focus, allow pointer interaction, expose a translated accessible name and respect reduced motion.

#### Scenario: Refreshing and navigating

- **WHEN** a reviewer refreshes data or navigates while another request is active
- **THEN** one indicator remains visible until all current loading completes
- **AND** a fast request still leaves visible feedback for 300ms after completion
- **AND** failures retain their existing messages, and unmounted sources release activity

### Requirement: Device preview sizes

The showroom navbar SHALL offer one accessible icon button that cycles Small
(390px) → Medium (768px) → Big (100% available width), defaulting to Big. The
control SHALL change `--showroom-device-width`, used as the main showroom
content's maximum width, without changing the URL or browser history.

#### Scenario: Identifying the device control

- **WHEN** the device control is displayed
- **THEN** its icon, accessible name and tooltip SHALL identify the current size and next action
- **AND** the button SHALL sit to the right of the theme control and use filled active styling only for Small and Medium

#### Scenario: Constraining preview content

- **WHEN** a reviewer selects a preview size
- **THEN** demos SHALL render directly in the main document without a device-preview iframe
- **AND** the navbar SHALL retain its normal width and the settings layout SHALL adapt to the content container
- **AND** component media queries and portaled dialogs SHALL retain the actual browser viewport

#### Scenario: Resizing without navigation

- **WHEN** a reviewer clicks the device control or activates it with Enter or Space
- **THEN** the maximum content width cycles through 390px, 768px and 100%
- **AND** the same control retains focus and updates its icon, accessible name and tooltip
- **AND** no document loads, route changes or browser-history entries are added
- **AND** there is one showroom navbar and no nested preview document

#### Scenario: Navigation and reload

- **WHEN** a reviewer navigates within the showroom
- **THEN** the current width remains active and ordinary Back/Forward navigation works
- **WHEN** the document reloads
- **THEN** the chosen width is restored, and selecting Big removes the saved preference

#### Scenario: Viewing on a smartphone

- **WHEN** the browser is narrower than 640px
- **THEN** the device control is hidden and content is capped by the available width

#### Scenario: Preserving state while resizing

- **WHEN** a reviewer switches between Small, Medium and Big
- **THEN** the existing page resizes without reloading or remounting
- **AND** sample-data edits, unsaved inputs and preview settings remain intact
- **AND** resizing the browser preserves open dialogs and their normal modal behavior

### Requirement: Shareable main-page headings

Each main-page section H2 SHALL support copying its section URL by pointer or keyboard.
This includes persistent page sections inside language, security and invoice tabs.
Dialog titles, preview controls, unsaved preview content and headings inside existing
links or controls SHALL retain their own interactions.

#### Scenario: Opening a homepage card

- **WHEN** a reviewer clicks a homepage card title or activates its card link with Enter
- **THEN** the linked example page opens without copying a section URL or adding a fragment
- **AND** the title does not become a separate focusable copy control

#### Scenario: Sharing a showroom section

- **WHEN** a reviewer activates a main-page H2
- **THEN** the URL keeps its route and query, updates its fragment and is copied to the clipboard
- **AND** success-colored “copied” text appears beside the title with a fade and short slide from the left, reversing after three seconds without shifting content
- **AND** repeating the copy restarts that timer, reduced motion removes the slide, and a live region announces success
- **AND** an error toast directs the reviewer to the address bar if copying fails
- **WHEN** the reviewer reloads or opens the copied URL
- **THEN** the matching heading scrolls into view below sticky navigation, including after loading
