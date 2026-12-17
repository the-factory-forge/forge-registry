# Changelog

## Unreleased

- **Projects and Interventions** group deletion in the detail header menu. Interventions hosts can opt in with `onRequestDelete` and provide their own confirmation.

- **Interventions** supports preview without delivery via `sendDisabledReason` and shares an organizer menu with confirmation before cancelling and re-inviting guests in the showroom.

- **Settings** adds inline editing with optimistic save feedback and retry for shared company contact fields and an optional Accounting connector for confirmed invoice payment details.

- **Interventions** places the title and actions above the panel, shows the organizer during review, accepts host calendar actions and limits the end picker to times after the selected start.

- **Interventions** keeps on-site contacts without a phone number. Hosts must accept an omitted or empty phone.

- **Interventions** distinguishes roles with colored badges and groups the invitation content in a preview card. Choose one employee as lead from their badge. Preserve the optional `lead` flag in participant JSON when syncing hosts. The return action sits above the detail panel.

### Host migrations

- **Reports** has been removed, including `pluginIcons.reports`. Use
  [Workflow Steps](docs/workflow-steps.md) for navigation. Keep the editor,
  version history, approval rules and any report icon in the host.

- **Time tracking** now accepts entries without a project and supports multiple
  categories. [Migrate SQLite and the writers together](docs/time-tracking.md#migrating-existing-time-entries).
  Make `project_id` nullable, preserve existing category links in `time_entry_category`
  and use `categoryIds`. Forward the [`onTimer` mode](docs/time-tracking.md#employee-workspace)
  because a null project without a mode still stops the timer.
- **Interventions** separates the [on-site contact](docs/interventions.md#on-site-contact)
  from invitation recipients and can display the organizer. Hosts using the storage
  companion must add a nullable `site_contact` text column for JSON. No backfill is needed.

### Behavior

- **Showroom** keeps Categories under Administration in the intranet sidebar and removes
  the duplicate link from the Time tracking preview.
- **Time tracking** requires a task name to start, switch or resume a timer and
  keeps intervals shorter than a minute. Users can edit entries inline, pause and
  resume timers, recover drafts with an employee-specific `draftScope` and export
  filtered weekly reports as CSV. See [draft recovery](docs/time-tracking.md#draft-recovery-and-pause)
  and [weekly reports](docs/time-tracking.md#weekly-reports-and-csv).
  Team activity shows one week per row. The timer hides the saved label and the
  extension button has an icon. The button hides when the extension confirms this
  site's connection and returns after disconnecting. Older builds keep it visible.
- **Intranet** uses consistent directory and editor layouts for Employees, Products
  and Interventions. The demo adds Time tracking, Interventions and Categories
  in the [sidebar](docs/intranet-sidebar.md#plugin-placement).
- **Auth** places the Home breadcrumb above the centered 403 message. The account
  preview no longer repeats the workspace header.
- **Showroom search** ranks title matches first.

### Contributor workflows

- **Plugin upgrades** now [favor one-time host migrations](CONTRIBUTING.md#migrations-and-compatibility)
  and require a supported consumer or contract to justify compatibility code.
- **Editing** defaults to [optimistic inline edits](DESIGN.md#editing-and-save-feedback)
  for new or changed editors. Destructive actions still require server confirmation.
- The **Agents** guide explains how to [check MCP input schemas](docs/agents.md#input-schema-compatibility)
  when a client rejects the tool catalog.
- **CI** now builds the showroom and runs Interventions tests in Chromium.
- **Dependencies** received transitive updates to address security alerts.
- **Contributors** now [read and update this changelog](AGENTS.md#changelog)
  as part of each meaningful change.

## Releases

- [v0.0.6 — Newsletter signup, booking focus and page rendering](docs/releases/v0.0.6.md)

[All release notes](docs/releases/)
