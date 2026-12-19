# Changelog

## Unreleased

- **Intranet shell** marks only the child as current when its parent links to the same page. The demo opens Accounting on Offers and adds expandable links for Time tracking, Reservations and Menus.

- **Accounting** applies the document tax rate to catalog products without an explicit rate. Customer links in both directories now show the account owner. A different issued recipient appears separately. Update Accounting, Products connector and storage together.

- **Accounting** shows the next authorized action after totals according to delivery, offer decisions and invoice balance.

- **Invoices** inherit the accepted offer’s recipient override. Staff can change it before issue. Hosts attaching payment data must supply a matching billed recipient. Delivery requires an email. Invoices share inline editing, recipient selection and section ordering with offers. The PDF groups lines by section. The line editor accepts decimal hours and whole minutes.

- **Offers** can address a document to a copied or manually entered contact and preview draft PDFs in place. The PDF shows notes above the lines. Drag a section handle to reorder the entire group. Upgrade Accounting, storage and PDF together for recipient overrides. The line dialog offers per-unit and hourly pricing.

- **Accounting** shares grouped, inline-editable lines and a searchable product picker across offers and invoices. Hosts can pass authorized collaborators. New manual CHF lines default to 8.1% tax. Existing rates are preserved. No database migration is required.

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
