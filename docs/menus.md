# Menus

`@forge/menus` provides a public restaurant menu and staff pages for items,
categories, and reusable allergen and dietary labels. `@forge/menus-storage`
adds Drizzle tables and typed server operations. It
also installs Drive storage for private image uploads. No restaurant routes,
sessions, database migration, or bucket configuration are installed automatically.

Menu settings, category forms and dishes use `@forge/multilingual-layout`.
Pin a language to edit two translations together, including dish size names.
Prices and other shared settings appear once. A single save includes all translations.

The item action bar stays visible while editing. Invalid base-language names,
size names and prices are highlighted inline and focused when saving.

## Install and integrate

```sh
pnpm dlx shadcn@4.24.1 add @forge/menus-storage
```

Import `MenuPage`, `MenuItemsPage`, `MenuItemEditorPage`, `MenuTaxonomyPage`, and
their types from `@/components/plugins/menus`. Import `createMenusService`,
the Drizzle tables, and `menuImageDeleteGuard` only from
`@/components/plugins/menus/server`. Compose those tables, Drive tables and
`pluginLocks` into the host schema; generate and review one project migration.
Remove the former `menusPlugin()` registration and obsolete installed file. Menus
business tables no longer register with Better Auth. Follow the
[persistence and cutover guide](./persistence.md), preserving saved dishes, spice
levels, sizes and icons. Historical SQL remains an upgrade fixture only.

The host configures `createDriveStorage` for a `menu-item` scope. Its
`resolveScope` callback must verify that the item exists and that the current
staff session may manage it. Pass `menuImageDeleteGuard` as `canDelete` so Drive
cannot remove a selected image. Then pass that Drive storage instance to
`createMenusService({ db, drive, baseLocale, authorize })`. The `authorize`
callback checks a fresh Better Auth session for every staff call. Wire the
service's `client(context)` methods through an authenticated host transport with
validated inputs and CSRF protection. Its `MenusClient` type describes the
browser contract. Do not expose the service's staff methods to anonymous users.

The server companion supplies no Better Auth endpoints. The host owns its
routes and maps only `MenuError.code` values (`INVALID`, `NOT_FOUND`, `FORBIDDEN`,
`CONFLICT`, `IN_USE`, `STORAGE`) to safe HTTP responses. It must not return raw
database or S3 errors.

## Menu data and pages

One `MenuItem` belongs to at most one category. Its individual price is optional;
amounts use minor currency units, including sizes with their own prices. The
website supplies the currency label to the UI. Each
item has translated name and description, display order, visibility, sold out
status, optional image, spice level, and label IDs. Categories and labels have translated
names. An empty or absent requested translation falls back to `baseLocale` for
that whole entity. The base language name is required. Menu data remains in the
restaurant's database; no menu copy or branding ships in the registry.

Call `service.publicMenu(locale)` in the public route's server loader and pass
the result to `MenuPage`. It includes only visible items assigned to a category, grouped in display
order. Sold out items stay on the menu with a label. Supply `locale`, `currency`,
and a stable `imageUrl(itemId)` from the host. `MenuPage` server-renders the full
menu and provides browser filters only for labels assigned to its supplied
visible items. Unused labels remain available in the staff editor. Guests can exclude dishes carrying any selected allergen and require
every selected dietary label. Both groups combine, empty categories disappear,
and Clear filters restores the menu. Labels on dishes and filter controls use
the same ingredient/diet icons and semantic status badges. Vegetarian and vegan
use `status-success`, Gluten uses `status-pending` for orange warning styling,
and Milk uses `status-info` for blue styling. The catalog defines each label's
tone; a selected filter also has a checked checkbox and focus-colored ring.
These colors identify labels rather than the severity of an allergic reaction. Filter headings,
instructions, result counts and empty messages are overridable through `labels`.
There is no ordering or checkout flow.

Pass `MenuItemEditorPage.labelsHref` to show a pencil link beside Labels that opens
the host's label management page (`MenuTaxonomyPage` in the showroom). Omit it when
that page is unavailable to the current user. Override `labels.manageLabels` for
the accessible name and tooltip. Existing integrations can omit the new prop.
When the item has unsaved changes, both this link and Back offer Save, Discard changes, and
Cancel. Saving validates the whole item and navigates only after success; errors
retain the draft for retry. Cancel retains the form, and Discard changes navigates
without saving. A pending save blocks both links.

Browser Back/Forward and other SPA transitions must be blocked by the host router
before it unmounts the editor. Connect `onNavigationStateChange` to a stable host
callback tracking `{ dirty, pending }`, and pass `blockedNavigation: { proceed, reset }`
while a transition is blocked. The same dialog then resumes the original transition
on successful Save or Discard, or cancels it without losing the draft. Validation
errors cancel the transition and focus the invalid field; storage errors keep the
dialog open for retry. Hosts should avoid redirecting from `onSaved` while resolving
a blocked transition, especially after creating a new item.

The showroom shares `useShowroomEditorGuard` in `src/showroom/routing.tsx` with
the Blog editor. It uses TanStack Router's `useBlocker({ withResolver: true })` for dirty
items, preceded by a blocker that rejects navigation during pending saves. Both
check for pathname changes and read the latest editor state, so same-item Drive
folder navigation remains available. The successful new-item redirect bypasses
blocking after persistence; it is suppressed when resuming a dialog transition.
The Menu editor owns native protection for cross-document navigation, reload and
tab closure. Hosts should set the router's `enableBeforeUnload: false` to avoid
installing an additional handler. Browsers provide their own leave-page warning
for those native departures. The editor reports a clean state synchronously before confirmed navigation to avoid a second
warning. See [TanStack navigation blocking](https://tanstack.com/router/latest/docs/guide/navigation-blocking)
and `src/showroom/menus/menu-admin-preview.tsx` for the host adapter. Hosts without this adapter
retain the portable Back and Labels link protection and native unload warnings;
SPA history protection still needs the host router.

`MenuTaxonomyPage` accepts the same `onNavigationStateChange` and
`blockedNavigation` props for its category and label dialogs. Only the open editor
reports dirty or pending state; changes to translations, position, label type and
icon are protected. Cancel in the leave dialog keeps the editor open with its
fields intact. Save validates and persists before resuming navigation; invalid
fields return to the editor and storage errors keep the leave dialog available for
retry. Native reload and page departures also warn while the open editor is dirty
or saving. Hosts must connect their router to protect SPA Back/Forward.

The Menu editor module in `editor.tsx` owns item and taxonomy forms, validation,
save acceptance and unsaved-change protection, separately from the Blog editor.
List loading and reordering remain in `use-menu-items.ts`; taxonomy loading remains
in `use-categories-and-labels.ts`. Existing page names, props and admin exports are
unchanged. Install the full `@forge/menus` item to include `editor.tsx` and the local
shared controls in `ui.tsx`.

## Default labels and badges

`menuLabelPresets` exports the standard catalog with stable IDs, translated names
in English, French, German and Italian, icons and semantic tones. Its allergens
cover the [14 groups listed by EFSA](https://www.efsa.europa.eu/en/safe2eat/food-allergens):
gluten-containing cereals, crustaceans, eggs, fish, peanuts, soy, milk, tree nuts,
celery, mustard, sesame, sulphites, lupin and molluscs. The dietary options include
vegetarian, vegan, pescatarian, halal and kosher. Specialized nutrition
labels such as low carb, keto and sugar-free, along with alcohol-free, are not
included by default. Hosts can still supply their own labels. The default catalog omits gluten-free, dairy-free,
lactose-free, egg-free, tree-nut-free, peanut-free, soy-free and sesame-free
choices to avoid duplicating the allergen exclusion controls.

`MenuPage` shows only choices assigned to at least one visible dish, including
supplied custom labels. Labels used only by hidden items do not appear publicly.
Available choices come from the full supplied menu and stay available when guest
filters hide matching dishes. Staff retain the complete catalog in the taxonomy
and item editors so they can assign labels before they appear publicly. The
catalog never assigns or infers labels for a dish. Hosts keep responsibility for their ingredient and dietary data.

Known labels use their preset ID or a recognized name in the supported languages
to choose their icon and badge color. Existing host-assigned IDs are preserved
for filtering and replace their matching default option to avoid duplicates.
Custom labels default to a generic allergen or diet icon. Staff can choose an icon
in the New/Edit label dialog, which previews the choice before saving. The taxonomy
list shows each icon before its name; the item editor, public dishes and filters
use the same saved choice. Choose Automatic to restore the preset or generic icon.

`MenuLabel.icon` and `MenuViewLabel.icon` accept a `MenuLabelIcon` value from
`menuLabelIcons`. An omitted icon on update preserves the saved choice; explicit
`null` clears it. The storage service validates and persists icons. Apply the
generated incremental label-icon migration before using the updated storage
companion. Override `icon`, `automaticIcon` and `iconNames` through `labels` to
translate the selector. Partial `iconNames` overrides retain English fallbacks.

Icon changes keep the existing badge colors. Unknown allergens use blue
informational badges; unknown dietary labels use green badges. `MenuLabelBadge`,
`MenuLabelSymbol` and their props types are exported for host views. Public allergen
and dietary choices sort alphabetically by their displayed names in the current
locale. Comparison ignores case and accent differences, and custom labels follow
the same ordering. The optional localized `filterLabels` prop remains supported;
its supplied order does not override alphabetical ordering or introduce unused
choices. Assigned custom labels remain available.

The showroom seeds its staff taxonomy with the catalog. Production installation
does not insert database rows. To populate a new host's taxonomy, use the catalog's
`kind`, `position` and `translations` with the existing authorized `saveLabel`
operation, omitting `id` for creation. Keep the returned database IDs for items;
the badges recognize the translated names. Review existing labels before seeding
to avoid creating duplicates. Seeding labels does not alter the table structure.

## Sizes and prices

`MenuItem.sizes` is an optional ordered array of `MenuItemSize` values. Each size
has a stable `id`, an integer `priceMinor` and translated names in `translations`.
Use labels such as Small/Large, 30 cm/40 cm for pizzas, or 2 dl/5 dl/1.5 l for
drinks. The host supplies the currency; all size prices use its minor units.
For example:

```ts
sizes: [
  { id: "30-cm", priceMinor: 2200, translations: { en: "30 cm", fr: "30 cm" } },
  { id: "40-cm", priceMinor: 2800, translations: { en: "40 cm", fr: "40 cm" } },
];
```

The first size is the default selection. Saving sizes sets the item's existing
`priceMinor` to that first price so older views still have a usable default.
The public menu shows every size and price in wrapping chips. Guests select a
size with native radio controls or arrow keys; the header price updates and is
announced. This selection is display information and does not create an order.
An empty or absent sizes array keeps the single-price display.

Staff add sizes in the item editor, translate their names using the language
tabs, and edit each price. Every size needs a base-language name; missing names
in other languages fall back individually. Removing every size restores the
single-price input. Removal takes effect when the item is saved. Override
`sizes`, `addSize`, `sizeName`, `removeSize`, `sizeHelp` and `baseSizeNameRequired`
through `labels`. The showroom's House pasta demonstrates two portion sizes.

The service validates at most 20 sizes, unique nonempty IDs, translated names
and exact nonnegative prices up to one billion minor units. New items omitting
sizes default to an empty array. Older clients omitting sizes during an update
preserve the saved array and its first price; send `sizes: []` to clear it.
The storage companion persists sizes and includes their localized names and
prices in public menus. Installing source does not apply the size migration.

## Spice information

Spiciness is dish information, independent of dietary labels and filters.
`MenuItem.spiceLevel` accepts `0`, `1`, `2` or `3`. It is optional for existing
host adapters; new items default to zero and older clients that omit it during
an update preserve the saved level. Send zero explicitly to clear the indicator.
The service validates the range, stores it with the item and returns it in
`publicMenu`. The database constraint also rejects values outside the range.

The item editor offers Not spicy, Mildly spicy, Spicy and Extremely spicy choices.
Public dishes show an orange badge with one, two or three decorative flames and
visible translated text. Zero shows no badge. Override `spiceLevel`, `notSpicy`,
`mildSpice`, `mediumSpice` and `hotSpice` through `labels`. `MenuSpiceBadge` and
its props type are exported for other host views. The showroom demonstrates a
two-flame dish and French badge labels.

Spicy is no longer part of the default dietary catalog. If a host already uses
Spicy as a dietary label, review each dish's heat level and retire that legacy
label through its normal taxonomy workflow. Source installation does not alter
existing labels or infer a heat level from them.

## Category navigation

Category tabs at the top scroll to the matching section, keep the full menu on
the page, and highlight the current section while scrolling. Their names and
order come from the supplied categories, so each website can use Starters, Tapas,
Vegetarian dishes, or its own categories. The sticky row scrolls horizontally on
narrow screens and omits categories without matching dishes. Its accessible
name uses `labels.categories`. Hosts with a fixed header can set
`--menu-top-offset` on the page through `className`, for example
`className="[--menu-top-offset:4rem]"`, to keep tabs and section headings below it.

Use `MenuItemsPage` for the staff directory, `MenuItemEditorPage` on dedicated
`/menus/new` and `/menus/:id` routes, and `MenuTaxonomyPage` for short category
and label forms. Supply the host's `MenusClient`, language options, destinations,
and optional router Link adapter. Use `labelsOnly` for a workspace’s shared
allergen and dietary catalogue. Flat item creation defaults to hidden. For a
grouped editor, opt into `visibleOnCreate` and authorize both create and edit.

The editor can crop an optional photo before the first save. It saves the dish,
then uploads and associates the photo in its private Drive space. Forward the
optional upload ticket `entryId` so retries reuse the same file. Unselect an
image before deleting its Drive file. Remove all Drive files before deleting a
dish.

The public image route calls `service.readPublicImage(itemId)` and returns its
`Response`. It checks that the item is currently visible, belongs to a category and references
a ready image file in its own Drive space. The response has `Cache-Control: no-store`
and never exposes a signed Drive URL. Do not place a cache in front of this
route unless hiding an item also invalidates that cache. Existing in-flight
responses cannot be revoked.

## Item editor lifetime

While the first item request is pending, pass `item={null}` with the same Back
link, locales and currency to show the loading editor. Omit `item` to create a dish.
Supply the item and its callbacks when the request succeeds.

Keep the `MenusClient` reference stable while editing. `MenuItemEditorPage` starts
a fresh editor when the client or item ID changes, including creation/edit
transitions; hosts do not need to key the page themselves. Earlier saves may
finish on the server, but cannot update the replacement editor, show feedback or
call `onSaved` after replacement or unmount.

Refreshing the same item or navigating its photo folders preserves the local
draft and version. Only a successful save advances that version; concurrent
server changes still produce the existing conflict error. Fields remain editable
during save, while duplicate submissions wait. Saving submits a snapshot and
retains later typing on both success and failure. Hosts still navigate from
creation to the saved item's edit route in `onSaved`.

Terminal60 is the recorded Menus consumer and needs a separate reviewed adoption.
Its installed editor was not changed or verified for these lifetime rules.

## Item list lifecycle

The private `use-menu-items.ts` module owns item and category reads, saved order
and versions, optimistic moves, deletion results and refresh. Loaded rows remain
visible during refresh or a failed read. Reordering failures restore the accepted
order and reload current data; writes wait while reads or earlier writes finish.

Keep the `MenusClient` reference stable while using the list. Replacing it starts
a fresh list session and clears unconfirmed selections, single-delete dialogs and
drag gestures. Earlier responses cannot change or reload the replacement list,
even when item IDs are reused. A confirmed bulk deletion continues through its
original client and retains only failed items for retry. Single deletions refresh
the list after success; bulk deletions accept each removed row without interrupting
the remaining batch with a read. The public page and client interfaces are unchanged.

## Category and label lifecycle

The private `use-categories-and-labels.ts` module owns category and label reads, optimistic
changes, canonical save results and refresh. Loaded rows remain visible during
refresh; writes wait for that read to finish. Failed writes retain dialog drafts
and deletion confirmations for retry. Replacing the client starts a fresh taxonomy
session, so earlier reads and writes cannot update or refresh the new client's data.
Its pending operations also cannot block the new session. Hosts should keep the
client reference stable while editing; replacing it resets the session's dialogs.
The public `MenuTaxonomyPage` props and `MenusClient` interface are unchanged.
Install the complete `@forge/menus` item so the private module is included.

Terminal60 is the recorded Menus consumer. Its adapter and category route were
reviewed alongside the item-list route at `487436539604f77f449cf9e2808d85e57b6a6605`: both routes memoize the
client, and writes invalidate host queries before returning. Adoption remains
pending; preserve its localized menus, Drive integration and authorization.
The template does not install Menus. Other installations remain uninspected.

## Reordering items

The item editor omits the display-order field. Staff reorder items with the grip
handles in `MenuItemsPage`, using mouse/touch dragging or the Up/Down arrow keys
on a focused handle. Search must be cleared before moving rows. Saving disables
further moves; a failed save keeps the previous order and reloads current data.
While dragging, a floating name/category preview follows the pointer and the
source row fades. A line above or below the hovered row marks the exact insertion
position. Escape, pointer cancellation, or dropping on the source or outside the
table clears the preview without saving a move.
The table uses saved item positions. Public menus keep their category order and
apply item ordering within each category; dragging never changes an item's category.

Wire the optional `MenusClient.reorder(order)` method through the host's staff
transport to enable handles. It receives the complete ordered list of item IDs
and versions and returns the saved items in that order. The storage companion
checks fresh edit authorization and saves positions in one transaction. Duplicate
IDs, stale versions, and missing or added items reject the entire change. Item
content stays unchanged, and changed positions increment versions so stale item
editors cannot overwrite the new order. No schema migration is needed. Existing
clients without this method still render the table without handles.

## Printing

`MenuPrintPage` and `MenuPrintPageProps` provide a branded print preview in the
existing `@forge/menus` item. Add an authorized staff route and pass its URL as
the optional `printHref` on `MenuItemsPage` to show the Print menu link. Existing
hosts without that prop retain their current toolbar. No storage update or
database migration is needed.

Load the current menu with `service.publicMenu(locale)` in the host loader, or
use `buildMenu` with the existing items, categories, labels and base locale. Pass
the resulting sections to the preview:

```tsx
<MenuPrintPage
  sections={sections}
  locale={locale}
  currency="CHF"
  restaurantName={restaurant.name}
  logo={restaurant.logo}
  initialTitle="Menu"
  initialFooter=""
  backHref={menuManagementHref}
  linkComponent={HostLink}
  labels={translatedLabels}
/>
```

`logo` is optional and accepts the Image shim's `src`, `alt`, dimensions,
`srcSet` and `sizes`. Supply a logo suitable for the host's light background.
Branding belongs to the host. The title and footer are editable only for the
current session. Returning to the page restores the supplied defaults.

The paper includes every visible dish in its existing order, descriptions, all
size prices, assigned labels, spice information and sold-out text. It excludes
hidden dishes, empty categories and dish photos. Public allergen/dietary filters
do not affect printing. The current locale and existing fallback rules apply.

Staff choose A4 portrait or A5 landscape, defaulting to A4, then use Print / Save PDF.
The component prepares an isolated iframe containing only the paper and copies
the host's styles. Print geometry ships in the component. The host still supplies
the normal semantic tokens, Tailwind utilities and font roles, including a light
theme. Styles, fonts and the optional logo must load before the dialog opens;
failure keeps the settings and allows retry. Empty menus cannot be printed.

The browser dialog supplies final pagination and PDF saving. Select the matching
paper size, orientation and 100% scale, and disable browser headers and footers. Menus flow
onto additional pages. Categories share a page when they fit; a category longer
than one page can continue on the next. Headings stay with their first dish.
An individual dish longer than a page may split. A5 means individual pages,
not booklet imposition. There is no saved menu, direct PDF endpoint, or layout
editor. The screen preview adapts to narrow screens; the print dialog shows the
actual page breaks. Hosts own authorization and must guard the print route
before loading staff data.

In the showroom, open a menu’s **Preview**, then **Paper**. The legacy **Item
list** still has its own **Print menu** action. Print labels are optional additions to `MenusLabels` with
English defaults. Override them together with existing sold-out and spice labels
for the host's language.

## Showroom and checks

Preview `/en/menus`, `/fr/menus`, and `/en/admin/menus`. In-memory edits survive
client navigation and reset on reload. The staff preview includes a failure
toggle and Drive's upload flow. Run `pnpm test`, `pnpm typecheck`, `pnpm check`,
`pnpm build`, and browser tests, then verify a local shadcn consumer install
before publishing. Test the storage companion against disposable SQLite and
S3 services; do not point it at a restaurant or TC database during development.

The 2026-11-12 composition review covered 26 menu, photo and print journeys,
PostgreSQL/MinIO persistence, and a disposable install including Agents Menus.
Terminal60 tested its own adapter separately without reinstalling this source.
Its dish-media prefix is host-owned. These checks predate SQLite and didn't
cover physical printers, Google integration or production.

## Action confirmations

Successful updates use the shared [action toast](./action-toast.md). Errors stay
with the form. The dependency installs automatically; wrap the persistent host
layout in `ActionToastProvider` to retain confirmations across navigation and
translate its Close label. Existing callback and label props are unchanged.

## Optimistic updates

See the [optimistic action contract](./optimistic-actions.md) for immediate UI
changes, rollback, server-confirmed operations and host callback requirements.
The plugin installs its TanStack Query dependency through `@forge/optimistic-action`.

## Menu adoption

Export `menuCards` and `menuCardSections` from the storage schema and generate a
forward migration in the host. Include nullable dish prices and category IDs,
category versions and descriptions, and menu type, weekly and currency fields.
Remove the dish category’s `NOT NULL` constraint before enabling category deletion
that preserves dishes; do not rewrite migrations already applied to a host. Existing
prices, dish identities, category links and image keys are preserved. The
association table starts empty until staff attach categories to a menu.

Wire `MenuWorkspace` to the authenticated Menus and menu clients. The host
provides menu and dish links and today’s date in the restaurant’s time zone.
Bind `search` and `onSearchChange` to host URL state for per-menu dish search.
Use `cardsClient(actor)` for staff writes, and `previewCard(actor, id, locale)`
for saved private previews. Public routes use `publicCards(locale, date)` and
`readPublicCardImage(id, date)` together.
Render the saved projection with `MenuCardPage` or the staff-only
`MenuCardPreview` component. Pass a host-authorized image URL to private
previews when staff need to see photos on unpublished cards. Existing flat
integrations can keep their current routes and operations.

A standard or set menu orders references to categories. Editing a shared
category changes every menu that uses it. Detaching it preserves the dishes
and files. Use separate categories for offers with different prices or copy.
Put a set price in the translated description. Keep absent prices distinct from
zero and treat the currency label as display text only.

Weekly menus group courses by day. Starting next week copies the structure
and selected weekdays into new empty categories on an unpublished menu.
A retry with the same request ID must reuse that copy. Check that changing the
new week leaves the original unchanged.

Test public menus and photos against the same restaurant date. Only published
menus within their inclusive dates expose visible dishes. A shared dish remains
available through any other eligible menu. A staff Web or Paper preview reads
saved content without publishing it. Paper omits photos and guest filters.
When adopting an existing media adapter, preserve its object keys. Moving bytes
is a separate [storage migration](https://github.com/the-factory-forge/home/blob/main/docs/contracts.md#object-storage).

## Category and dish pickers

In a standard or set menu, select **Category** to search existing categories or
create a translated category. **Add** links an existing category and shares its
dishes. Weekly sections stay with their original menu.

In a dish’s actions, **Move up** and **Move down** reorder it immediately.
**Move to category** opens a search for eligible destinations in the same menu.
Select a destination and choose **Move**. Shared destinations are excluded.
Weekly destinations show the day and course.

## Unassigned dishes and category deletion

The workspace keeps unassigned dishes below the menus, alongside the existing
unattached-category section. Both sections start closed and remember explicit toggles
independently. A link with an unassigned-dish search opens its results. Staff can find a preserved dish and assign it through
the item editor. No separate directory is needed for that recovery path. Unassigned
dishes and their photos are excluded from public menus and print, even if the dish
was previously visible. Their private files and labels remain available to staff.

Deleting a category keeps its dishes by default. The confirmation can explicitly
include its dishes; existing file guards still apply and failure changes nothing.
Shared and weekly categories cannot be deleted through this action.

`removeCategory(id, menu, options)` accepts `deleteItems` and an `items` snapshot of
IDs and versions. For a nonempty category, the snapshot must match its complete
current contents. This prevents a confirmation from affecting dishes added or
edited by another staff member. Omit `deleteItems` to preserve the dishes. Older
callers omitting `options` retain empty-only deletion. `listUnassigned()` is optional
on host clients; the workspace can use `list()` and filter by a null category.

Custom Drive adapters need the optional `deleteSpaces()` operation only for
deleting a category and all its dishes atomically. `createDriveStorage` provides
it. Older adapters can still preserve dishes; delete-all fails safely with a
storage error until the adapter supports that operation.

## Sorting menu items

The item table starts in saved display order. Sorting a column affects the current view. Drag and keyboard moves are available in ascending Display order with an empty search. Select Display order ascending to resume moving items. Use `MenuItemsPage.sort` and `onSortChange` to bind the view to the host URL. The editor can forward file and trash sorting through `driveOrder`.
