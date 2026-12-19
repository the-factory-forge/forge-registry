# Changelog

## Unreleased

- **Interventions.** Edit participant roles and contact details inline. Select a name, phone number or email to copy it, or use the adjacent icon to call or write. Invite existing site contacts with a guest ID. The optional Interventions × Mailing connector renders individual CC and BCC notices with private calendar imports. Hosts supply expiring download links and persist the messages. Enable copy-aware review with `onDownloadCalendarCopy`. Refresh the UI, storage and invitation builder together.

- **Interventions.** Transfer Organizer from the employee role menu with `organizerSelection`. The preview closes from its original trigger position.

- **Interventions.** Store optional phone, contact role, customer reference and invitation exclusion in participant JSON. Update the server resolver and mailing integration together before using exclusions.

- **Interventions.** Select multiple employees, customers and guests with tabs. Edit roles, phone and invitations in an expandable table. Existing contacts and organizer controls appear in the table. Notes is now Description. Refresh `@forge/tabs` and `@forge/employee-picker` dependencies.

- **Employees.** Install `@forge/employee-picker` independently to use the searchable dialog without the staff directory. Existing Employees imports still work.

## Releases

- [v0.0.8 — Time tracking, Support notifications and calendar updates](docs/releases/v0.0.8.md)

- [v0.0.7 — Intervention planning, company settings and time tracking](docs/releases/v0.0.7.md)

- [v0.0.6 — Newsletter signup, booking focus and page rendering](docs/releases/v0.0.6.md)

[All release notes](docs/releases/)
