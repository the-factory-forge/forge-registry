# Changelog

## Unreleased

- **Drive** keeps the confirmation buttons in place while the trash preview loads.

- **Core notifications** adds [device push settings and Support updates](docs/notifications.md) at `/notifications`. Migrate the two SQLite tables, mount the worker and schedule delivery once per minute.

- **Contributor workflow** moves plugin behavior and acceptance checks into integration guides and tests. Follow the [registry release checks](docs/agent-workflow.md#registry-release-checks) and [shared Forge contracts](docs/agent-workflow.md#shared-forge-contracts).

- **Supports–GitHub** embeds uploaded images in new issues and replies. Update Supports storage and both connector items together. Mount the [signed image endpoint](docs/supports-github.md#host-wiring) to serve existing private S3 images. Anyone with a link can view its image.

- **Showroom** labels the pagination demo’s actions column and identifies each post’s action cell for screen readers.

- **Time tracking** accepts one optional category on every entry. Replace `categoryIds` with nullable `categoryId`, update Time Tracking, Time Entries and storage together, and [migrate SQLite](docs/time-tracking.md#migrating-existing-time-entries). The migration keeps the lowest UUID per entry and drops extra links and the join table.

- **Time tracking** removes Pause and Resume from the web timer. Reinstall `@forge/time-tracking` and `@forge/time-entries` and remove custom `pause`, `resume` and `paused` labels. Recorded intervals remain intact.

- **Interventions** previews pending calendar changes and removed guests before manual sending. Hosts should pass the last sent snapshot and keep the organizer stable per UID. Use the new personal copy scope once per organizer and send text updates thereafter. Preserve existing technical organizer addresses on older events.

- **Showroom** keeps Blogs and other category previews usable when browser storage is blocked. Edits then last until the page reloads.

- **Blogs and Menus** use the pinnable multilingual layout for posts, menus, categories and dishes.
  Reinstall the affected plugins and Blogs storage. Forward `additionalTitles` on post creation
  and `pinned` in controlled editor views. Picker dialogs accept `className` for wider forms.

- **French and German** use gender-neutral wording and the middle dot (`·`).
  The French Employees demo now shows `Employé·e·s`. Refresh `accounting-settings`
  and `privacy-content`. At the next release sync, apply the rule to every site's
  root `AGENTS.md` and all existing French and German translations. Recheck
  host overrides after registry installation.

- **Products** lets staff pin a language and edit two translations together.
  Reinstall `@forge/products` to include `@forge/multilingual-layout`.

- **Multilingual layout** adds `@forge/multilingual-layout` for side-by-side translations.
  Pinning a language shades its fields and opens the next translation automatically.

- **Interventions and Menus** use searchable dialogs to add employees or guests, link or create menu categories, and move dishes. Reinstall the affected plugin to include `@forge/picker-dialog`.

- **Time tracking** uses separate dialogs to search, select and create projects and categories for timers and time entries.

- **Support** retries all eligible Pending GitHub tickets across pages on manual
  refresh. Update `supports`, `supports-storage` and `supports-github-server`.
  [Wire the manual refresh](docs/supports-github.md#host-wiring) to `github.retryPending(context)`.
  The showroom also supports individual retries from the queue and discussion.

- **Showroom search** shows each example’s directory icon before its title.

- **Plugin refresh buttons** now share Support’s orange spinner while loading.
  A failed read shows **Error** with a slashed refresh icon on the button.
  Select it to retry. Update `status` and `loading-indicator` with the affected
  plugins and connectors, and `calendar` with Reservations. Hosts can translate
  `refreshError`.

- **Support** shows 24-hour UTC time after the date in the queue and ticket discussions by default.

- **Calendar** adds [`@forge/calendar`](docs/calendar.md) for event schedules.
  Week and Day highlight today while keeping hour and half-hour lines visible.
  Reinstall `@forge/reservations` to include it and remove the obsolete
  `plugins/reservations/year.tsx`. Existing staff URLs and props still work.

- **Auth** adds passkey sign-in and management, authenticator setup and recovery
  codes. Reinstall `@forge/auth` for `qrcode.react` and wire the host verification
  callbacks and session checks described in [Auth](docs/intranet-auth.md).

- **Attachments** adds a showroom example for cropping and marking up an image
  with `@forge/attachment-crop`.

- **Support** adds a + beside its sidebar link to open a ticket on the current
  page. Update `sidebar-navigation` and `supports`, then wire the
  [sidebar action](docs/supports.md#host-routes-and-navigation) in the host shell.

- **Support** opens new tickets in a right-side panel. The camera beside Images
  captures the current page. Use Edit beside Remove to crop and mark up any
  draft image on a ticket or reply. Reinstall `supports` for
  `html2canvas-pro` and the new `@forge/attachment-crop` item using `react-image-crop`.

- **Support** now uses a headset icon in the showroom and intranet navigation.

- **Support** now calls `onRefresh` once when tickets load on each queue visit.
  Remove duplicate refresh effects from host routes when updating.

- **Buttons and attachments** now offer a `FloatingToolbar` for grouped actions.
  Attachment previews place upload, change and remove controls in the top-right corner.

## Releases

- [v0.0.7 — Intervention planning, company settings and time tracking](docs/releases/v0.0.7.md)

- [v0.0.6 — Newsletter signup, booking focus and page rendering](docs/releases/v0.0.6.md)

[All release notes](docs/releases/)
