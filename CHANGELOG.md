# Changelog

## Unreleased

- **Interventions.** Store optional phone, contact role, customer reference and invitation exclusion in participant JSON. Update the server resolver and mailing integration together before using exclusions.

- **Interventions.** Add participants with the shared employee picker. Hosts can supply `customers` alongside `createGuestId` to add a customer as an external guest. Refresh registry dependencies to include `@forge/employee-picker`.

- **Employees.** Install `@forge/employee-picker` independently to use the searchable dialog without the staff directory. Existing Employees imports still work.

## Releases

- [v0.0.8 — Time tracking, Support notifications and calendar updates](docs/releases/v0.0.8.md)

- [v0.0.7 — Intervention planning, company settings and time tracking](docs/releases/v0.0.7.md)

- [v0.0.6 — Newsletter signup, booking focus and page rendering](docs/releases/v0.0.6.md)

[All release notes](docs/releases/)
